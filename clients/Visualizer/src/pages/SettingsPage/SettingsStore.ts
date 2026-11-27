import { makeAutoObservable, runInAction } from 'mobx';
import type { TEditStoryInfoDto, TVersion } from '@story/protocol';
import {
    hasErrors,
    storyFormOf,
    toUpdateBody,
    validateStoryForm,
    type TStoryFormErrors,
    type TStoryFormValue,
} from '@story/ui';
import { deepEqual } from '@story/shared';
import { errorMessage } from '../../core/http/errorMessage';
import { writeResult } from '../../core/http/writeResult';
import { DraftResource } from '../../core/DraftResource/DraftResource';
import type { GitModule } from '../../modules/GitModule/GitModule';
import type { StoryModule } from '../../modules/StoryModule/StoryModule';

type TSettingsStoreOptions = {
    story: Pick<StoryModule, 'loadEditInfo' | 'updateInfo'>;
    git: Pick<GitModule, 'refresh'>;
};

const isEditInfo = (value: unknown): value is TEditStoryInfoDto =>
    typeof value === 'object' && value !== null && 'access' in value && value.access === 'edit';

export class SettingsStore {
    // a save attempt shows the form errors until the story info moves to another version
    private submittedAt: TVersion | null = null;

    readonly resource: DraftResource<TEditStoryInfoDto, TStoryFormValue>;
    private readonly story: TSettingsStoreOptions['story'];

    constructor({ story, git }: TSettingsStoreOptions) {
        this.story = story;
        this.resource = new DraftResource<TEditStoryInfoDto, TStoryFormValue>({
            toDraft: storyFormOf,
            sameDraft: deepEqual,
            parseCurrent: (current) => (isEditInfo(current) ? current : null),
            write: async (_base, value, version) => {
                const result = await writeResult(() => story.updateInfo(toUpdateBody(value, version)));
                // the git author email follows a changed story email
                if (result.status === 'ok') await git.refresh();
                return result;
            },
            persistKey: 'settings',
            storedDraft: (value) => ({ ...value, password: '', passwordConfirm: '' }),
        });
        makeAutoObservable<SettingsStore, 'story'>(this, { story: false, resource: false }, { autoBind: true });
    }

    get info(): TEditStoryInfoDto | null {
        return this.resource.base;
    }

    get value(): TStoryFormValue | null {
        return this.resource.draft;
    }

    get submitted(): boolean {
        return this.submittedAt !== null && this.submittedAt === this.resource.base?.version;
    }

    get errors(): TStoryFormErrors {
        return this.value ? validateStoryForm(this.value, { passwordRequired: false }) : {};
    }

    get dirty(): boolean {
        return this.resource.dirty;
    }

    get submitBlocked(): boolean {
        return this.value === null || this.resource.stale !== null || (this.submitted && hasErrors(this.errors));
    }

    setValue(value: TStoryFormValue) {
        this.resource.edit(value);
    }

    async load(): Promise<void> {
        this.resource.startLoading();
        try {
            const info = await this.story.loadEditInfo();
            runInAction(() => this.resource.load(info));
        } catch (e) {
            runInAction(() => this.resource.showLoadError(errorMessage(e)));
        }
    }

    save(): Promise<boolean> {
        const { base } = this.resource;
        if (!base || !this.value || this.resource.saving) return Promise.resolve(false);
        this.submittedAt = base.version;
        if (this.submitBlocked) return Promise.resolve(false);
        return this.resource.save();
    }
}
