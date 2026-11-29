import '@story/shared'; // installs the global `_`
import { describe, expect, it, vi } from 'vitest';
import type { TImageDto } from '@story/protocol';
import { ApiError } from '../../../core/http/ApiError';
import { ImageEditorStore } from '../ImageEditorStore';

const image = (version: string, url: string | null = `${version}-url`): TImageDto => ({
    owner: 'characters',
    id: 'annie',
    file: 'data/characters/annie.webp',
    version,
    url,
});

const deferred = <T>() => {
    let resolve: (value: T) => void = () => {};
    const promise = new Promise<T>((done) => (resolve = done));
    return { promise, resolve };
};

const setup = (current: TImageDto = image('v1'), confirmed = true) => {
    const images = {
        get: vi.fn(() => Promise.resolve(current)),
        upload: vi.fn(() => Promise.resolve(image('v2'))),
        remove: vi.fn(() => Promise.resolve(image('v2', null))),
        generate: vi.fn(() => Promise.resolve(image('v2'))),
        listFiles: vi.fn(() => Promise.resolve([])),
    };
    const confirm = vi.fn(() => Promise.resolve(confirmed));
    const store = new ImageEditorStore({ images, ui: { confirm }, owner: 'characters', id: 'annie' });
    return { store, images, confirm };
};

const started = async (current?: TImageDto, confirmed?: boolean) => {
    const context = setup(current, confirmed);
    context.store.start();
    await vi.waitFor(() => expect(context.store.image).not.toBeNull());
    return context;
};

describe('ImageEditorStore', () => {
    it('loads the image on start and lists files only with a link folder', async () => {
        const { store, images } = await started();
        expect(store.preview('').shown).toEqual({ file: 'data/characters/annie.webp', url: 'v1-url' });
        expect(images.listFiles).not.toHaveBeenCalled();
    });

    it('drops a load that answers after the release', async () => {
        const { store, images } = setup();
        const late = deferred<TImageDto>();
        images.get.mockReturnValueOnce(late.promise);
        const release = store.start();
        release();
        late.resolve(image('v1'));
        await late.promise;
        expect(store.image).toBeNull();
    });

    it('refuses a file that is not an image without calling the API', async () => {
        const { store, images } = await started();
        const saved = await store.upload(new File(['x'], 'notes.txt', { type: 'text/plain' }));
        expect(saved).toBeNull();
        expect(store.error).toBe('Only PNG, WebP and JPEG images can be uploaded.');
        expect(images.upload).not.toHaveBeenCalled();
    });

    it('removes after the confirm, and keeps the image when it is cancelled', async () => {
        const cancelled = await started(image('v1'), false);
        expect(await cancelled.store.remove()).toBeNull();
        expect(cancelled.images.remove).not.toHaveBeenCalled();

        const { store, images, confirm } = await started();
        expect(await store.remove()).toEqual(image('v2', null));
        expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: 'Remove image?' }));
        expect(images.remove).toHaveBeenCalledWith('characters', 'annie', 'v1');
        expect(store.busy).toBeNull();
    });

    it('shows the image on disk and the stale message when the version moved', async () => {
        const { store, images } = await started();
        images.remove.mockRejectedValueOnce(new ApiError(409, { error: 'stale', current: image('v3') }));
        expect(await store.remove()).toBeNull();
        expect(store.image).toEqual(image('v3'));
        expect(store.error).toBe('The image changed on disk. Remove it again if you still want to.');
    });

    it('keeps a generate guard message until the description is edited', async () => {
        const { store, images } = await started(image('', null));
        expect(await store.generate('  ', undefined)).toBeNull();
        expect(store.error).toBe('Write a description of the picture first.');
        expect(images.generate).not.toHaveBeenCalled();
        store.descriptionEdited();
        expect(store.error).toBeNull();

        await store.upload(new File(['x'], 'notes.txt', { type: 'text/plain' }));
        store.descriptionEdited();
        expect(store.error).not.toBeNull();
    });

    it('generates from the description with the current version', async () => {
        const { store, images } = await started();
        expect(await store.generate('Annie at the well', undefined)).toEqual(image('v2'));
        expect(images.generate).toHaveBeenCalledWith('characters', 'annie', 'v1', 'Annie at the well');
    });
});
