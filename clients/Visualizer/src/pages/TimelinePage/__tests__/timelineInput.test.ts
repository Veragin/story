import { afterEach, describe, expect, it } from 'vitest';
import { Camera, type TScenePointerEvent } from '../../../canvas';
import { key } from '../../../canvas/__tests__/helpers';
import { timelineAxisZoom, trackAxisKeys } from '../canvas/timelineInput';
import { TimelineUiState } from '../TimelineUiState';

const pointer = (shiftKey = false): TScenePointerEvent => ({
    world: { x: 0, y: 0 },
    screen: { x: 0, y: 0 },
    client: { x: 0, y: 0 },
    button: 0,
    shiftKey,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    hit: null,
    tolerance: 4,
    native: new MouseEvent('pointermove'),
});

describe('timelineAxisZoom', () => {
    afterEach(() => window.sessionStorage.clear());

    it('scales time around the anchor and leaves y and the camera zoom alone', () => {
        const uiState = new TimelineUiState({ isChapterVisible: () => true });
        const camera = new Camera({ x: 500, y: -40, minZoom: 1, maxZoom: 1 });
        const zoom = timelineAxisZoom(uiState, camera);
        const anchorTime = uiState.xToTime(camera.x + 300);
        zoom.zoomAt(300, 2);
        expect(zoom.axis).toBe('x');
        expect(uiState.xToTime(camera.x + 300)).toBeCloseTo(anchorTime, 6);
        expect(camera.y).toBe(-40);
        expect(camera.zoom).toBe(1);
    });
});

describe('trackAxisKeys', () => {
    it('locks a chapter drag to the held axis key, Shift frees it, nothing held means no drag', () => {
        const keys = trackAxisKeys();
        expect(keys.chapterDragAxis(pointer())).toBeNull();
        expect(keys.chapterDragAxis(pointer(true))).toBe('both');
        key('keydown', 'KeyX', 'x');
        expect(keys.chapterDragAxis(pointer())).toBe('x');
        key('keydown', 'KeyZ', 'y');
        expect(keys.chapterDragAxis(pointer())).toBeNull();
        key('keyup', 'KeyX', 'x');
        expect(keys.chapterDragAxis(pointer())).toBe('y');
        window.dispatchEvent(new Event('blur'));
        expect(keys.chapterDragAxis(pointer())).toBeNull();
        keys.dispose();
        key('keydown', 'KeyX', 'x');
        expect(keys.chapterDragAxis(pointer())).toBeNull();
    });
});
