import type { Camera, ISceneInteraction, Scene, TAxisZoom, TDragAxis, TScenePointerEvent } from '../../../canvas';
import type { TimelineUiState } from '../TimelineUiState';
import { STRIP_HEIGHT } from '../timelineTypes';
import type { TimeStripShape } from './TimeStripShape';

const AXIS_KEYS = new Set(['x', 'y']);

// time zooms around the cursor; the camera's own zoom stays locked at 1
export const timelineAxisZoom = (uiState: TimelineUiState, camera: Camera): TAxisZoom => ({
    axis: 'x',
    zoomAt: (sx, factor) => {
        const t = uiState.xToTime(camera.x + sx);
        const pps = uiState.setPps(uiState.pps * factor);
        camera.set({ x: t * pps - sx });
    },
});

export type TAxisKeys = {
    // a plain drag must not shift chapter times by accident
    chapterDragAxis: (e: TScenePointerEvent) => TDragAxis | null;
    dispose: () => void;
};

export const trackAxisKeys = (): TAxisKeys => {
    const held = new Set<string>();
    // e.key, not e.code: the letter must follow the keyboard layout (QWERTZ swaps Y and Z)
    const onKeyDown = (e: KeyboardEvent) => {
        const letter = e.key.toLowerCase();
        if (AXIS_KEYS.has(letter)) held.add(letter);
    };
    const onKeyUp = (e: KeyboardEvent) => held.delete(e.key.toLowerCase());
    const onBlur = () => held.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return {
        chapterDragAxis: (e) => {
            if (e.shiftKey) return 'both';
            const x = held.has('x');
            const y = held.has('y');
            if (x === y) return null;
            return x ? 'x' : 'y';
        },
        dispose: () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', onBlur);
        },
    };
};

export const attachStripPan = (scene: Scene, strip: TimeStripShape): (() => void) => {
    const camera = scene.camera;
    const inStrip = (screenY: number) => screenY >= scene.size.height - STRIP_HEIGHT;
    const setHover = (x: number | null) => {
        if (strip.hoverX === x) return;
        strip.hoverX = x;
        scene.invalidate();
    };
    let lastX = 0;
    const interaction: ISceneInteraction = {
        priority: -1,
        onPointerDown: (e) => {
            if (!inStrip(e.screen.y)) return false;
            lastX = e.screen.x;
            return true;
        },
        onPointerMove: (e) => {
            camera.panByScreen(e.screen.x - lastX, 0);
            lastX = e.screen.x;
            setHover(e.screen.x);
        },
        onHover: (e) => setHover(inStrip(e.screen.y) ? e.screen.x : null),
        getCursor: (e) => (inStrip(e.screen.y) && (!e.hit || e.hit === strip) ? 'grab' : undefined),
    };
    const onLeave = () => setHover(null);
    scene.canvas.addEventListener('pointerleave', onLeave);
    const offInteraction = scene.addInteraction(interaction);
    return () => {
        scene.canvas.removeEventListener('pointerleave', onLeave);
        offInteraction();
    };
};
