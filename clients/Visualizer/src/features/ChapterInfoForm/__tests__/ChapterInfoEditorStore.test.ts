import '@story/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockModules } from '../../../test-utils/mockModules';
import { ChapterInfoEditorStore } from '../ChapterInfoEditorStore';

describe('ChapterInfoEditorStore', () => {
    beforeEach(() => sessionStorage.clear());

    it('shows a stale save as a conflict with the chapter on disk', async () => {
        const { modules } = createMockModules();
        const store = new ChapterInfoEditorStore({ chapterId: 'village', modules });
        await store.load();
        const draft = store.draft;
        if (!draft) throw new Error('not loaded');
        store.setDraft({ ...draft, title: 'Mine' });
        const chapter = await modules.chapter.getChapter('village');
        const theirs = await modules.chapter.updateChapter('village', { version: chapter.version, title: 'Theirs' });

        expect(await store.save()).toBe(false);
        expect(store.conflict?.current).toMatchObject({ version: theirs.version, title: 'Theirs' });
        expect(store.error).toBeNull();
    });
});
