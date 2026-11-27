import '@story/shared'; // installs the global `_`
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiModule } from '../../../modules/AiModule/AiModule';
import { createMockModules } from '../../../test-utils/mockModules';
import {
    click,
    doubleClick,
    drag,
    hover,
} from '../../../canvas/__tests__/helpers';
import { get, mount, unmount } from '../../../test-utils/dom';
import { ChapterGraphStore } from '../ChapterGraphStore';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { BOX } from '../canvas/autoLayout';
import { ChapterGraphCanvas } from '../canvas/ChapterGraphCanvas';
import { CHAPTER_UI_KEYS } from '../chapterTypes';
import { loadCamera } from '../../../core/persistedCamera';
import { isCameraState } from '../../../canvas';

const CAMERA_OFFSET = 40;
const PASSAGE_ID = 'kingdom-annie-intro';

describe('ChapterGraphCanvas', () => {
    let store: ChapterGraphStore;
    let release: () => void;
    let canvas: HTMLCanvasElement;
    let ai: AiModule;

    const boxCenter = (passageId: string): [number, number] => {
        const p = store.positions[passageId];
        if (!p) throw new Error(`No position for ${passageId}`);
        return [
            p.x + BOX.width / 2 + CAMERA_OFFSET,
            p.y + BOX.height / 2 + CAMERA_OFFSET,
        ];
    };

    beforeEach(async () => {
        sessionStorage.clear();
        const { modules } = createMockModules();
        store = new ChapterGraphStore({
            chapterId: 'kingdom',
            modules,
            ui: createTestStoreUi(),
        });
        release = store.start();
        await vi.waitFor(() => expect(store.status).not.toBe('loading'));
        ai = modules.ai;
        mount(<ChapterGraphCanvas store={store} ai={ai} />);
        canvas = get<HTMLCanvasElement>('canvas');
    });

    afterEach(() => {
        unmount();
        release();
    });

    it('a single click on a passage selects it and opens its editor', () => {
        act(() => click(canvas, ...boxCenter(PASSAGE_ID)));
        expect(store.selectedId).toBe(PASSAGE_ID);
        expect(store.editor?.passageId).toBe(PASSAGE_ID);
    });

    it('dragging a passage moves it without opening its editor', () => {
        const [x, y] = boxCenter(PASSAGE_ID);
        const before = store.positions[PASSAGE_ID];
        act(() => drag(canvas, [x, y], [x + 60, y + 30]));
        expect(store.selectedId).toBe(PASSAGE_ID);
        expect(store.editor).toBeNull();
        expect(store.positions[PASSAGE_ID]).toEqual({
            x: (before?.x ?? 0) + 60,
            y: (before?.y ?? 0) + 30,
        });
    });

    it('a click on empty canvas deselects but keeps the editor open', () => {
        act(() => click(canvas, ...boxCenter(PASSAGE_ID)));
        act(() => click(canvas, 5000, 5000));
        expect(store.selectedId).toBeNull();
        expect(store.editor?.passageId).toBe(PASSAGE_ID);
    });

    it('saves the camera on unmount and restores it on the next mount', () => {
        const key = CHAPTER_UI_KEYS.camera('kingdom');
        expect(loadCamera(key, isCameraState)).toBeNull();
        unmount();
        const saved = loadCamera(key, isCameraState);
        expect(saved).toEqual({
            x: -CAMERA_OFFSET,
            y: -CAMERA_OFFSET,
            zoom: 1,
        });

        mount(<ChapterGraphCanvas store={store} ai={ai} />);
        canvas = get<HTMLCanvasElement>('canvas');
        act(() => click(canvas, ...boxCenter(PASSAGE_ID)));
        expect(store.selectedId).toBe(PASSAGE_ID);
    });

    it('selecting programmatically does not open the editor', () => {
        act(() => store.select(PASSAGE_ID));
        expect(store.editor).toBeNull();
    });

    it('a double click still opens the editor', () => {
        act(() => doubleClick(canvas, ...boxCenter(PASSAGE_ID)));
        expect(store.editor?.passageId).toBe(PASSAGE_ID);
    });

    it('inserts a clicked passage for a pending @, then opens the editor on the next click', async () => {
        await ai.load();
        ai.setOpen(true);
        ai.applyEvent({ type: 'status', status: 'ready' });
        expect(ai.visible).toBe(true);
        const release = ai.passages.attachChapter(store);
        ai.setDraft('see @pa');

        act(() => click(canvas, ...boxCenter(PASSAGE_ID)));
        expect(ai.draft).toBe(`see @passage:${PASSAGE_ID} `);
        expect(store.editor).toBeNull();

        act(() => click(canvas, ...boxCenter(PASSAGE_ID)));
        expect(store.editor?.passageId).toBe(PASSAGE_ID);
        release();
    });

    it('shows a compact tooltip over a passage and hides it off the boxes', () => {
        act(() => hover(canvas, ...boxCenter(PASSAGE_ID)));
        expect(document.body.textContent).toContain(
            `${PASSAGE_ID} · click to edit`
        );
        act(() => hover(canvas, 5000, 5000));
        expect(document.body.textContent).not.toContain('click to edit');
    });
});
