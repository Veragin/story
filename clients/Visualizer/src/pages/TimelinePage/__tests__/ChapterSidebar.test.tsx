// @vitest-environment jsdom
import { act } from 'react';
import { observer } from 'mobx-react-lite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    $,
    click,
    get,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { ApiError } from '../../../core/http/ApiError';
import {
    startMockModules,
    settle,
    type TStartedMockModules,
} from '../../../test-utils/mockModules';
import { ModulesContext } from '../../../app/useModules';
import { TimelineStore } from '../TimelineStore';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { ChapterSidebar } from '../ChapterSidebar';
import { formatTime } from '../canvas/timeScale';

const CHAPTER = 'village';
const DOC_COMMENT = 'textarea[data-field="docComment"]';
const ADD_CHILD = 'input[data-field="children.add"]';
const CONDITION = 'textarea[data-field="children.0.condition"]';

const SelectedChapterSidebar = observer(
    ({ store }: { store: TimelineStore }) => {
        const chapterId = store.selectedChapterId;
        return chapterId ? (
            <ChapterSidebar
                key={chapterId}
                store={store}
                chapterId={chapterId}
            />
        ) : null;
    }
);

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
                <SelectedChapterSidebar store={store} />
            </ModulesContext.Provider>
        );
        await act(settle);
    });

    const selectChapter = async (id: string) => {
        act(() => store.uiState.select({ kind: 'chapter', id }));
        await act(settle);
    };

    const savedChildren = async (id: string) =>
        (await stores.modules.chapter.getChapter(id)).children;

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

    it('lists the parent chapters and selects one', async () => {
        expect(
            get('[data-form-section="Parent chapters"] [data-parent="kingdom"]')
        ).toBeTruthy();
        click('[data-parent="kingdom"]');
        await act(settle);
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

    it('opens a child chapter', async () => {
        await selectChapter('kingdom');
        click('[data-child="village"] [data-action="open-child"]');
        await act(settle);
        expect(store.uiState.selected).toEqual({
            kind: 'chapter',
            id: 'village',
        });
        expect(get('[data-testid="chapter-sidebar"]').textContent).toContain(
            'village'
        );
    });

    it('links an existing chapter as a draft edit', async () => {
        typeInto(get<HTMLInputElement>(ADD_CHILD), 'Wedding');
        click('[data-option="wedding"]');
        await act(settle);
        expect(get('[data-child="wedding"]').dataset.expanded).toBe('true');
        expect(await savedChildren(CHAPTER)).toEqual([]);

        click('[data-action="save"]');
        await act(settle);
        expect(await savedChildren(CHAPTER)).toEqual([
            { chapterId: 'wedding', condition: '' },
        ]);
    });

    it('creates a child chapter, saves the parent with the link and stays on it', async () => {
        typeInto(get<HTMLTextAreaElement>(DOC_COMMENT), 'Thomas wakes up');
        typeInto(get<HTMLInputElement>(ADD_CHILD), 'Castle gate');
        click('[data-create="castleGate"]');
        await act(settle);

        const created = await stores.modules.chapter.getChapter('castleGate');
        expect(created.title).toBe('Castle gate');
        expect(created.location).toBe('village');
        expect(created.timeRange).toMatchObject({
            start: formatTime(store.chapterRange(CHAPTER)?.end ?? NaN),
        });
        const parent = await stores.modules.chapter.getChapter(CHAPTER);
        expect(parent.children).toEqual([
            { chapterId: 'castleGate', condition: '' },
        ]);
        expect(parent.docComment).toBe('Thomas wakes up');
        expect(store.uiState.selected).toEqual({
            kind: 'chapter',
            id: CHAPTER,
        });
        expect(get('[data-child="castleGate"]').dataset.expanded).toBe('true');
        expect(get<HTMLButtonElement>('[data-action="discard"]').disabled).toBe(
            true
        );
    });

    it('keeps the link of a created chapter in the draft when the save fails', async () => {
        vi.spyOn(stores.modules.chapter, 'updateChapter').mockRejectedValue(
            new ApiError(500, { error: 'internal', message: 'disk full' })
        );
        typeInto(get<HTMLInputElement>(ADD_CHILD), 'Castle gate');
        click('[data-create="castleGate"]');
        await act(settle);

        expect(
            (await stores.modules.chapter.getChapter('castleGate')).chapterId
        ).toBe('castleGate');
        expect(get('[data-child="castleGate"]')).toBeTruthy();
        expect(get('[data-testid="chapter-sidebar"]').textContent).toContain(
            'disk full'
        );
        expect(await savedChildren(CHAPTER)).toEqual([]);
        expect(get<HTMLInputElement>(ADD_CHILD).disabled).toBe(false);
    });

    it('removes a child', async () => {
        await selectChapter('kingdom');
        click('[data-child="village"] [data-action="remove-child"]');
        expect($('[data-child="village"]')).toBeNull();
        click('[data-action="save"]');
        await act(settle);
        expect(await savedChildren('kingdom')).toEqual([]);
    });

    it('edits the condition of a child', async () => {
        await selectChapter('kingdom');
        click('[data-child="village"] [data-action="toggle-child"]');
        typeInto(get<HTMLTextAreaElement>(CONDITION), 'after the robbery');
        click('[data-action="save"]');
        await act(settle);
        expect(await savedChildren('kingdom')).toEqual([
            { chapterId: 'village', condition: 'after the robbery' },
        ]);
    });

    it('keeps the unsaved draft of the parent across opening a child', async () => {
        await selectChapter('kingdom');
        click('[data-child="village"] [data-action="toggle-child"]');
        typeInto(get<HTMLTextAreaElement>(CONDITION), 'after the robbery');
        click('[data-child="village"] [data-action="open-child"]');
        await act(settle);
        expect(store.uiState.selected).toEqual({
            kind: 'chapter',
            id: 'village',
        });

        click('[data-parent="kingdom"]');
        await act(settle);
        click('[data-child="village"] [data-action="toggle-child"]');
        expect(get<HTMLTextAreaElement>(CONDITION).value).toBe(
            'after the robbery'
        );
        expect(get<HTMLButtonElement>('[data-action="discard"]').disabled).toBe(
            false
        );
        expect(await savedChildren('kingdom')).toEqual([
            { chapterId: 'village', condition: 'asdasd' },
        ]);
    });
});
