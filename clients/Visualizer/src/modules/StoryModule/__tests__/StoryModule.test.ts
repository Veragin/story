import '@story/shared';
import { describe, expect, it, vi } from 'vitest';
import type { TMockBackend } from '../../../app/mockBackend';
import { createMockModules } from '../../../test-utils/mockModules';
import { StoryModule } from '../StoryModule';

const create = () => {
    const { api } = createMockModules();
    const requireLogin = vi.fn(() => Promise.resolve());
    const story = new StoryModule({ api: api.apis.story, auth: { requireLogin } });
    return { api, story, requireLogin };
};

const publicInfo = (api: TMockBackend) =>
    vi
        .spyOn(api.apis.story, 'getStoryInfo')
        .mockResolvedValueOnce({ access: 'public', id: 'example', name: 'Example', author: '', description: '' });

describe('StoryModule', () => {
    it('loads the story info once and sets the document title', async () => {
        const { api, story } = create();
        const get = vi.spyOn(api.apis.story, 'getStoryInfo');
        await Promise.all([story.load(), story.load()]);
        expect(story.info?.name).toBe('Example (mock)');
        expect(document.title).toBe('Example (mock) · Visualizer');
        await story.load();
        expect(get).toHaveBeenCalledTimes(1);
        await story.reload();
        expect(get).toHaveBeenCalledTimes(2);
    });

    it('loads again after a failed load', async () => {
        const { api, story } = create();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(api.apis.story, 'getStoryInfo').mockRejectedValueOnce(new Error('offline'));
        await story.load();
        expect(story.info).toBeNull();
        expect(error).toHaveBeenCalled();
        await story.load();
        expect(story.info?.name).toBe('Example (mock)');
        error.mockRestore();
    });

    it('asks for the password when the edit info is public, and keeps the unlocked info', async () => {
        const { api, story, requireLogin } = create();
        publicInfo(api);
        const info = await story.loadEditInfo();
        expect(requireLogin).toHaveBeenCalledOnce();
        expect(info.access).toBe('edit');
        expect(story.info).toBe(info);
    });

    it('refuses the edit info when the login does not unlock the story', async () => {
        const { api, story } = create();
        publicInfo(api);
        publicInfo(api);
        await expect(story.loadEditInfo()).rejects.toThrow(/password/);
    });

    it('updates the story info and shares the saved one', async () => {
        const { story } = create();
        const before = await story.loadEditInfo();
        const saved = await story.updateInfo({ version: before.version, name: 'Renamed' });
        expect(saved.name).toBe('Renamed');
        expect(story.info).toBe(saved);
        expect(document.title).toBe('Renamed · Visualizer');
    });

    it('reads the project', async () => {
        const { story } = create();
        expect((await story.getProject()).chapters.map((c) => c.id)).toEqual(['village', 'kingdom', 'wedding']);
    });
});
