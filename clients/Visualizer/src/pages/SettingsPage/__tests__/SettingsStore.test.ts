import '@story/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, type TMockBackend } from '../../../app/mockBackend';
import { GitModule } from '../../../modules/GitModule/GitModule';
import { StoryModule } from '../../../modules/StoryModule/StoryModule';
import { createMockAuth, settle } from '../../../test-utils/mockModules';
import { SettingsStore } from '../SettingsStore';
import { StoryEvents } from '../../../core/events/StoryEvents';

describe('SettingsStore', () => {
    let api: TMockBackend;
    let git: GitModule;
    let release: () => void;
    let requireLogin: ReturnType<typeof vi.fn<() => Promise<void>>>;
    let story: StoryModule;
    let store: SettingsStore;

    beforeEach(async () => {
        sessionStorage.clear();
        const events = new StoryEvents({ createEventSource: undefined });
        api = createMockBackend({ events });
        git = new GitModule({ api: api.apis.git, auth: createMockAuth(api), events, refreshDelayMs: 0 });
        release = git.start();
        await settle();
        requireLogin = vi.fn<() => Promise<void>>(() => Promise.resolve());
        story = new StoryModule({ api: api.apis.story, auth: { requireLogin } });
        store = new SettingsStore({ story, git });
    });

    afterEach(() => release());

    const edit = (patch: Partial<NonNullable<SettingsStore['value']>>) => {
        const value = store.value;
        if (!value) throw new Error('Not loaded');
        store.setValue({ ...value, ...patch });
    };

    it('loads the story into the form', async () => {
        await store.load();
        expect(store.info?.version).toBe('mock-story');
        expect(store.value).toMatchObject({ name: 'Example (mock)', email: '', password: '', mapWidth: '40' });
        expect(store.resource.loadError).toBeNull();
        expect(requireLogin).not.toHaveBeenCalled();
    });

    it('asks for the password when the story info is public, then loads again', async () => {
        const getStoryInfo = vi
            .spyOn(api.apis.story, 'getStoryInfo')
            .mockResolvedValueOnce({ access: 'public', id: 'example', name: 'Example', author: '', description: '' });
        await store.load();
        expect(requireLogin).toHaveBeenCalledOnce();
        expect(getStoryInfo).toHaveBeenCalledTimes(2);
        expect(store.info?.access).toBe('edit');
    });

    it('saves, updates the story info and keeps the form on the saved values', async () => {
        await store.load();
        edit({ name: 'Renamed', email: ' me@example.com ' });
        expect(await store.save()).toBe(true);
        expect(store.info).toMatchObject({ name: 'Renamed', email: 'me@example.com' });
        expect(store.info?.version).not.toBe('mock-story');
        expect(store.value?.email).toBe('me@example.com');
        expect(store.submitted).toBe(false);
        expect(story.info).toMatchObject({ name: 'Renamed' });
        expect(sessionStorage.length).toBe(0);
    });

    it('does not save an invalid form and blocks the submit', async () => {
        await store.load();
        const update = vi.spyOn(api.apis.story, 'updateStoryInfo');
        edit({ email: 'nope' });
        expect(await store.save()).toBe(false);
        expect(store.errors.email).toBeDefined();
        expect(store.submitBlocked).toBe(true);
        expect(update).not.toHaveBeenCalled();
    });

    it('shows a stale save as a conflict, then reloads or keeps mine', async () => {
        await store.load();
        const loaded = store.info;
        if (!loaded) throw new Error('Not loaded');
        await api.apis.story.updateStoryInfo({}, { version: loaded.version, name: 'Theirs' });

        edit({ name: 'Mine' });
        expect(await store.save()).toBe(false);
        expect(store.resource.stale?.current?.name).toBe('Theirs');
        expect(store.submitBlocked).toBe(true);

        expect(await store.resource.keepMine()).toBe(true);
        expect(store.resource.stale).toBeNull();
        expect(store.value?.name).toBe('Mine');
        expect(store.info?.name).toBe('Mine');
        expect(store.submitted).toBe(false);

        const saved = store.info;
        if (!saved) throw new Error('Not saved');
        await api.apis.story.updateStoryInfo({}, { version: saved.version, name: 'Theirs again' });
        edit({ name: 'Mine again' });
        await store.save();
        store.resource.reload();
        expect(store.resource.stale).toBeNull();
        expect(store.value?.name).toBe('Theirs again');
    });

    it('keeps an unsaved form across a reload, without the password', async () => {
        await store.load();
        edit({ name: 'Mine', password: 'secret1234', passwordConfirm: 'secret1234' });
        expect(JSON.stringify(Object.values({ ...sessionStorage }))).not.toContain('secret1234');

        const reloaded = new SettingsStore({ story, git });
        await reloaded.load();
        expect(reloaded.value).toMatchObject({ name: 'Mine', password: '', passwordConfirm: '' });
        expect(reloaded.dirty).toBe(true);
    });

    it('refreshes git after a save, which picks up the author email from the story email', async () => {
        await git.setup({ remoteUrl: 'https://example.com/story.git', branch: 'main', initial: 'push' });
        expect(git.config?.authorEmail).toBe('example@story.local');
        await store.load();
        edit({ email: 'author@example.com' });
        expect(await store.save()).toBe(true);
        expect(git.config?.authorEmail).toBe('author@example.com');
    });
});
