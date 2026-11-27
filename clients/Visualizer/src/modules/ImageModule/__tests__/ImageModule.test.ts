import '@story/shared';
import { describe, expect, it, vi } from 'vitest';
import type { TImageOwner } from '@story/protocol';
import type { TMockBackendOptions } from '../../../app/mockBackend';
import { ApiError } from '../../../core/http/ApiError';
import { createRequest } from '../../../core/http/request';
import { createMockModules } from '../../../test-utils/mockModules';
import { AI_IMAGE_CREDITS } from '../../AiModule/aiMock';
import { createImageApi } from '../imageApi';

const create = (options: Omit<TMockBackendOptions, 'events'> = {}) => {
    const { api, modules } = createMockModules(options);
    return { images: api.apis.image, image: modules.image, ai: modules.ai, mock: api };
};

const at = (owner: TImageOwner, id: string) => ({ owner, id });

describe('image mock', () => {
    it('has no images until one is uploaded, and keeps it in memory', async () => {
        const { images } = create();
        const none = await images.getImage(at('passages', 'village-thomas-intro'));
        expect(none).toMatchObject({ file: 'data/chapters/village/thomas.passages/intro.png', version: '', url: null });
        const up = await images.uploadImage(at('npcs', 'franta'), { version: '', data: 'iVBORw0KGgo=' });
        expect(up.file).toBe('data/npcs/Franta.png');
        expect(up.url).toBe('data:image/png;base64,iVBORw0KGgo=');
        expect(await images.getImage(at('npcs', 'franta'))).toEqual(up);
        await expect(images.uploadImage(at('npcs', 'franta'), { version: '', data: 'x' })).rejects.toMatchObject({
            isStale: true,
        });
        await expect(images.getImage(at('characters', 'nobody'))).rejects.toBeInstanceOf(ApiError);
        expect(await images.listImageFiles()).toEqual([{ file: up.file, url: up.url }]);
    });

    it('keeps the story landing image, reflected in the story info, until it is deleted', async () => {
        const { images, mock } = create();
        expect(await images.getImage(at('story', 'landing'))).toMatchObject({
            file: 'data/assets/landing.png',
            url: null,
        });
        await expect(images.getImage(at('story', 'cover'))).rejects.toBeInstanceOf(ApiError);
        const up = await images.uploadImage(at('story', 'landing'), { version: '', data: 'iVBORw0KGgo=' });
        expect(await mock.apis.story.getStoryInfo({})).toMatchObject({ hasLandingImage: true });
        await expect(images.deleteImage(at('story', 'landing'), { version: '' })).rejects.toMatchObject({
            isStale: true,
        });
        expect(await images.deleteImage(at('story', 'landing'), { version: up.version })).toMatchObject({ url: null });
        expect(await mock.apis.story.getStoryInfo({})).toMatchObject({ hasLandingImage: false });
    });
});

describe('image mock generation', () => {
    const generate = (images: ReturnType<typeof create>['images'], prompt: string, version = '') =>
        images.generateImage(at('characters', 'thomas'), { prompt, version });

    it('stores a WebP placeholder with a new version and charges AI_IMAGE_CREDITS', async () => {
        const { images, mock } = create({ aiCredits: 10, aiStepMs: 0 });
        expect((await mock.apis.ai.getAi({})).imageGeneration).toBe(true);
        const first = await generate(images, 'Thomas waving');
        expect(first).toMatchObject({ file: 'data/characters/thomas.webp', credits: 10 - AI_IMAGE_CREDITS });
        expect(first.url).toMatch(/^data:image\/webp;base64,UklGR/);
        const { credits, ...stored } = first;
        expect(await images.getImage(at('characters', 'thomas'))).toEqual(stored);
        expect(credits).toBe((await mock.apis.ai.getAi({})).credits);

        const second = await generate(images, 'Thomas sitting', first.version);
        expect(second.version).not.toBe(first.version);
    });

    it('refuses a stale version after charging, like the server', async () => {
        const { images, mock } = create({ aiCredits: 10, aiStepMs: 0 });
        await generate(images, 'Thomas waving');
        await expect(generate(images, 'Thomas again', '')).rejects.toMatchObject({ isStale: true });
        expect((await mock.apis.ai.getAi({})).credits).toBe(10 - 2 * AI_IMAGE_CREDITS);
    });

    it('fails on the word fail, without a charge', async () => {
        const { images, mock } = create({ aiCredits: 10, aiStepMs: 0 });
        await expect(generate(images, 'Please fail now')).rejects.toMatchObject({ code: 'ai_image_failed' });
        expect((await mock.apis.ai.getAi({})).credits).toBe(10);
    });

    it('checks availability, credits, the owner and the prompt first', async () => {
        const unavailable = create({ aiImageGeneration: false });
        expect((await unavailable.mock.apis.ai.getAi({})).imageGeneration).toBe(false);
        await expect(generate(unavailable.images, 'Thomas')).rejects.toMatchObject({ code: 'ai_unavailable' });
        await expect(generate(create({ aiCredits: 0 }).images, 'Thomas')).rejects.toMatchObject({
            code: 'ai_no_credits',
        });
        const { images } = create({ aiStepMs: 0 });
        await expect(
            images.generateImage(at('story', 'landing'), { prompt: 'A castle', version: '' })
        ).rejects.toMatchObject({ code: 'bad_request' });
        await expect(generate(images, '  ')).rejects.toMatchObject({ code: 'bad_request' });
        await expect(
            images.generateImage(at('passages', 'village-thomas-intro'), { prompt: '@forest.png', version: '' })
        ).rejects.toMatchObject({ code: 'bad_request' });
    });

    it('refuses a second generation of the same owner while one runs', async () => {
        const { images } = create({ aiStepMs: 20 });
        const running = generate(images, 'Thomas waving');
        await expect(generate(images, 'Thomas again')).rejects.toMatchObject({ code: 'ai_image_busy' });
        await running;
    });
});

describe('ImageModule', () => {
    it('uploads, removes and generates with the current version, and sets the credits left', async () => {
        const { image, ai } = create({ aiCredits: 10, aiStepMs: 0 });
        const uploaded = await image.upload('characters', 'thomas', '', 'iVBORw0KGgo=');
        expect(await image.get('characters', 'thomas')).toEqual(uploaded);
        const generated = await image.generate('characters', 'thomas', uploaded.version, 'Thomas waving');
        expect(generated).not.toHaveProperty('credits');
        expect(generated.file).toBe('data/characters/thomas.webp');
        expect(ai.credits).toBe(10 - AI_IMAGE_CREDITS);
        expect(await image.listFiles()).toEqual([{ file: generated.file, url: generated.url }]);
        expect(await image.remove('characters', 'thomas', generated.version)).toMatchObject({ url: null });
    });

    it('lists the image files of the play manifest as play file URLs', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(() =>
            Promise.resolve(
                new Response(JSON.stringify({ files: ['data/a.png', 'data/b.ts', 'data/c d.webp'] }), { status: 200 })
            )
        );
        const api = createImageApi(createRequest({ storyId: 'example', fetch }), { storyId: 'example' });
        const files = await api.listImageFiles();
        expect(files.map((f) => f.file)).toEqual(['data/a.png', 'data/c d.webp']);
        expect(files[0].url).toMatch(/^\/api\/stories\/example\/.*a\.png$/);
    });
});
