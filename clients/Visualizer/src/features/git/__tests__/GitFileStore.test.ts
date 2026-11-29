import '@story/shared';
import { describe, expect, it } from 'vitest';
import { createMockBackend } from '../../../app/mockBackend';
import { createMockAuth, settle } from '../../../test-utils/mockModules';
import { StoryEvents } from '../../../core/events/StoryEvents';
import { GitModule } from '../../../modules/GitModule/GitModule';
import { GitFileStore } from '../GitFileStore';

const PATH = 'data/layout/timeline.ts';

const setup = async () => {
    const events = new StoryEvents({ createEventSource: undefined });
    const api = createMockBackend({ events });
    const git = new GitModule({ api: api.apis.git, auth: createMockAuth(api), events, refreshDelayMs: 0 });
    const release = git.start();
    await settle();
    await git.setup({ remoteUrl: 'https://example.com/story.git', branch: 'main', initial: 'push' });
    const layout = await api.apis.chapter.getTimelineLayout({});
    await api.apis.chapter.updateTimelineLayout({}, layout);
    await settle();
    const store = new GitFileStore({ git, path: PATH });
    await store.load();
    return { api, git, store, release };
};

describe('GitFileStore', () => {
    it('loads the diff and the text, and saves an edit back to the diff view', async () => {
        const { store, release } = await setup();
        expect(store.file?.diff).toContain(`+++ b/${PATH}`);
        expect(store.editable).toBe(true);
        expect(store.dirty).toBe(false);

        store.setView('edit');
        store.setText('// edited\n');
        expect(store.dirty).toBe(true);
        expect(await store.save()).toBe(true);

        expect(store.dirty).toBe(false);
        expect(store.view).toBe('diff');
        expect(store.file?.text).toBe('// edited\n');
        expect(store.file?.diff).toContain('+// edited');
        release();
    });

    it('shows a conflict when the file changed meanwhile, and keeps mine on request', async () => {
        const { api, store, release } = await setup();
        await api.apis.git.updateGitFile({ path: PATH }, { version: store.file?.version ?? '', text: '// theirs\n' });

        store.setText('// mine\n');
        expect(await store.save()).toBe(false);
        await settle();
        expect(store.stale?.current?.text).toBe('// theirs\n');
        expect(store.text).toBe('// mine\n');

        await store.keepMine();
        expect(store.stale).toBeNull();
        expect(store.file?.text).toBe('// mine\n');
        release();
    });

    it('a path without a pending change fails to load and is not editable', async () => {
        const { git, release } = await setup();
        const store = new GitFileStore({ git, path: 'data/nothing.ts' });
        await store.load();
        expect(store.loadError).not.toBeNull();
        expect(store.editable).toBe(false);
        release();
    });
});
