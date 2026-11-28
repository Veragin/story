import { makeAutoObservable } from 'mobx';
import { MAX_IMAGE_BYTES, type TImageDto, type TImageOwner, type TMaybeCode } from '@story/protocol';
import { imageLinkPath, resolvePath } from '@story/shared';
import { isStaleError } from '../../core/http/staleConflict';
import { errorMessage } from '../../core/http/errorMessage';
import { Latest } from '../../core/Latest';
import { isImageDto } from '../../domain/dtoGuards';
import { aiErrorMessage } from '../../modules/AiModule/aiErrors';
import type { ImageModule } from '../../modules/ImageModule/ImageModule';
import type { TStoryImageFile } from '../../modules/ImageModule/imageApi';
import type { TStoreUi } from '../../shell/storeUi';
import { generateBlockReason } from './imageGeneration';
import { isUploadableImage, readBase64, toStoredImage } from './imageUpload';

export type TImageAction = 'upload' | 'remove' | 'generate';

export type TShownImage = { file: string; url: string };

export type TImagePreviewState = {
    link: string | undefined;
    shown: TShownImage | undefined;
    loadingOwn: boolean;
    loading: boolean;
    missingLink: string | undefined;
};

type TImageEditorStoreOptions = {
    images: Pick<ImageModule, 'get' | 'upload' | 'remove' | 'generate' | 'listFiles'>;
    ui: Pick<TStoreUi, 'confirm'>;
    owner: TImageOwner;
    id: string;
    // the folder `@<path>` links resolve against; without it no story image files are listed
    linkDir?: string;
};

export class ImageEditorStore {
    image: TImageDto | null = null;
    busy: TImageAction | null = null;
    error: string | null = null;
    files: readonly TStoryImageFile[] | null = null;
    filesError: string | null = null;
    // a generate guard message goes with the next edit
    private blocked = false;
    private readonly latest = new Latest();
    private readonly images: TImageEditorStoreOptions['images'];
    private readonly ui: TImageEditorStoreOptions['ui'];
    private readonly owner: TImageOwner;
    private readonly id: string;
    readonly linkDir: string | undefined;

    constructor({ images, ui, owner, id, linkDir }: TImageEditorStoreOptions) {
        this.images = images;
        this.ui = ui;
        this.owner = owner;
        this.id = id;
        this.linkDir = linkDir;
        makeAutoObservable<ImageEditorStore, 'latest' | 'images' | 'ui'>(
            this,
            { latest: false, images: false, ui: false },
            { autoBind: true }
        );
    }

    start(): () => void {
        const isLatest = this.latest.next();
        this.image = null;
        this.error = null;
        this.blocked = false;
        this.busy = null;
        void this.loadImage(isLatest);
        if (this.linkDir !== undefined) void this.loadFiles(isLatest);
        return () => this.latest.invalidate();
    }

    preview(text: string): TImagePreviewState {
        const link = this.linkDir === undefined ? undefined : imageLinkPath(text);
        const linkTarget = this.linkDir === undefined || !link ? undefined : resolvePath(this.linkDir, link);
        const linked = link ? this.files?.find(({ file }) => file === linkTarget) : undefined;
        const own = this.image?.url ? { file: this.image.file, url: this.image.url } : undefined;
        const loadingOwn = link === undefined && !this.image && !this.error;
        return {
            link,
            shown: link === undefined ? own : linked,
            loadingOwn,
            loading: loadingOwn || (!!link && this.files === null),
            missingLink: link && this.files !== null && !linked ? link : undefined,
        };
    }

    descriptionEdited() {
        if (this.blocked) this.clearError();
    }

    async upload(file: File): Promise<TImageDto | null> {
        this.clearError();
        if (!isUploadableImage(file)) {
            this.error = _('Only PNG, WebP and JPEG images can be uploaded.');
            return null;
        }
        if (file.size > MAX_IMAGE_BYTES) {
            this.error = _('The image is larger than %s MB.', String(MAX_IMAGE_BYTES / 1024 / 1024));
            return null;
        }
        const version = this.image?.version ?? '';
        return await this.save(
            'upload',
            async () => this.images.upload(this.owner, this.id, version, await readBase64(await toStoredImage(file))),
            _('The image changed on disk. Upload again to replace it.')
        );
    }

    async remove(): Promise<TImageDto | null> {
        const image = this.image;
        if (!image?.url) return null;
        const confirmed = await this.ui.confirm({
            title: _('Remove image?'),
            message: _('This deletes %s.', image.file),
            danger: true,
            confirmLabel: _('Remove'),
        });
        if (!confirmed) return null;
        this.clearError();
        return this.save(
            'remove',
            () => this.images.remove(this.owner, this.id, image.version),
            _('The image changed on disk. Remove it again if you still want to.')
        );
    }

    async generate(
        description: TMaybeCode<string> | undefined,
        linkFrom: string | undefined
    ): Promise<TImageDto | null> {
        this.clearError();
        const reason = generateBlockReason(description, linkFrom);
        if (reason !== null) {
            this.error = reason;
            this.blocked = true;
            return null;
        }
        if (this.image?.url) {
            const confirmed = await this.ui.confirm({
                title: _('Replace the image with a generated one?'),
                confirmLabel: _('Generate'),
            });
            if (!confirmed) return null;
        }
        const version = this.image?.version ?? '';
        const prompt = typeof description === 'string' ? description : '';
        return this.save(
            'generate',
            () => this.images.generate(this.owner, this.id, version, prompt),
            _('The image changed on disk. Generate again to replace it.')
        );
    }

    private clearError() {
        this.blocked = false;
        this.error = null;
    }

    private async loadImage(isLatest: () => boolean) {
        try {
            const image = await this.images.get(this.owner, this.id);
            if (isLatest()) this.setImage(image);
        } catch (e) {
            if (isLatest()) this.setError(errorMessage(e));
        }
    }

    private async loadFiles(isLatest: () => boolean) {
        try {
            const files = await this.images.listFiles();
            if (isLatest()) this.setFiles(files, null);
        } catch (e) {
            if (isLatest()) this.setFiles([], errorMessage(e));
        }
    }

    private async save(
        action: TImageAction,
        send: () => Promise<TImageDto>,
        staleMessage: string
    ): Promise<TImageDto | null> {
        const isLatest = this.latest.capture();
        this.busy = action;
        try {
            const saved = await send();
            if (!isLatest()) return null;
            this.setImage(saved);
            return saved;
        } catch (e) {
            if (!isLatest()) return null;
            if (isStaleError(e, isImageDto) && e.current) {
                this.setImage(e.current);
                this.setError(staleMessage);
            } else {
                this.setError(aiErrorMessage(e));
            }
            return null;
        } finally {
            if (isLatest()) this.setBusy(null);
        }
    }

    private setImage(image: TImageDto) {
        this.image = image;
    }

    private setError(error: string) {
        this.error = error;
    }

    private setFiles(files: readonly TStoryImageFile[], error: string | null) {
        this.files = files;
        this.filesError = error;
    }

    private setBusy(busy: TImageAction | null) {
        this.busy = busy;
    }
}
