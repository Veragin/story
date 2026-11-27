import '@story/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../../../api/mockApi';
import { ChapterInfoEditorStore } from '../ChapterInfoEditorStore';

describe('ChapterInfoEditorStore', () => {
    beforeEach(() => sessionStorage.clear());

    it('shows a stale save as a conflict with the chapter on disk', async () => {
        const api = createMockApi();
        const store = new ChapterInfoEditorStore('village', api);
        await store.load();
        const draft = store.draft;
        if (!draft) throw new Error('not loaded');
        store.setDraft({ ...draft, title: 'Mine' });
        const chapter = await api.getChapter('village');
        const theirs = await api.updateChapter('village', { version: chapter.version, title: 'Theirs' });

        expect(await store.save()).toBe(false);
        expect(store.conflict?.current).toMatchObject({ version: theirs.version, title: 'Theirs' });
        expect(store.error).toBeNull();
    });
});
