// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    click,
    get,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import {
    startMockModules,
    settle,
    type TStartedMockModules,
} from '../../../test-utils/mockModules';
import { ModulesContext } from '../../../app/useModules';
import { TimelineStore } from '../TimelineStore';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { ChapterSidebar } from '../ChapterSidebar';

const CHAPTER = 'village';
const DOC_COMMENT = 'textarea[data-field="docComment"]';

describe('ChapterSidebar', () => {
    let stores: TStartedMockModules;
    let store: TimelineStore;
    let openChapter: (chapterId: string) => void;

    beforeEach(async () => {
        sessionStorage.clear();
        stores = startMockModules();
        openChapter = vi.fn();
        store = new TimelineStore({
            modules: stores.modules,
            ui: createTestStoreUi(),
            openChapter,
        });
        await store.load();
        store.uiState.select({ kind: 'chapter', id: CHAPTER });
        await mountAsync(
            <ModulesContext.Provider value={stores.modules}>
                <ChapterSidebar store={store} chapterId={CHAPTER} />
            </ModulesContext.Provider>
        );
        await act(settle);
    });

    afterEach(() => {
        unmount();
        stores.release();
    });

    it('edits and saves the chapter info', async () => {
        typeInto(get<HTMLTextAreaElement>(DOC_COMMENT), 'Thomas wakes up');
        click('[data-action="save"]');
        await act(settle);
        expect(
            (await stores.modules.chapter.getChapter(CHAPTER)).docComment
        ).toBe('Thomas wakes up');
    });

    it('discards the edits', async () => {
        const docComment = get<HTMLTextAreaElement>(DOC_COMMENT);
        const original = docComment.value;
        typeInto(docComment, 'Thomas wakes up');
        click('[data-action="discard"]');
        await act(settle);
        expect(get<HTMLTextAreaElement>(DOC_COMMENT).value).toBe(original);
    });

    it('lists the parent chapters and selects one', () => {
        click('[data-parent="kingdom"]');
        expect(store.uiState.selected).toEqual({
            kind: 'chapter',
            id: 'kingdom',
        });
    });

    it('opens the passages and closes', () => {
        click('[data-action="open"]');
        expect(openChapter).toHaveBeenCalledWith(CHAPTER);
        click('[data-action="close"]');
        expect(store.uiState.selected).toBeNull();
    });
});
