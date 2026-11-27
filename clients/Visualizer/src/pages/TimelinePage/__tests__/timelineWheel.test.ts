import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimeManager } from '@story/shared';
import { createMockModules } from '../../../test-utils/mockModules';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { createCanvas, installFrames, uninstallFrames } from '../../../canvas/__tests__/helpers';
import { TimelineView } from '../canvas/TimelineView';
import { TimelineStore } from '../TimelineStore';

type TWheel = {
    sx: number;
    deltaY: number;
    deltaX?: number;
    deltaMode?: number;
    shiftKey?: boolean;
    ctrlKey?: boolean;
};

const SEQUENCE: TWheel[] = [
    { sx: 300, deltaY: -200 },
    { sx: 700, deltaY: 120, shiftKey: true },
    { sx: 50, deltaY: -3, deltaMode: 1, ctrlKey: true },
    { sx: 512.5, deltaY: -1.25, ctrlKey: true },
    { sx: 500, deltaY: 2, deltaMode: 2 },
    { sx: 240, deltaY: 0, deltaX: 80, shiftKey: true },
    { sx: 900, deltaY: -900 },
    { sx: 10, deltaY: 53 },
];

// recorded from the hand-written wheel handler TimelineView had before Scene's axis zoom option
const EXPECTED: { pps: number; x: number }[] = [
    { pps: 0.002678291284873022, x: 1771.3583402253767 },
    { pps: 0.0022370969277368566, x: 1364.2520033130609 },
    { pps: 0.002404108168581152, x: 1469.833473213335 },
    { pps: 0.0024086201000111025, x: 1473.5538352250464 },
    { pps: 0.0015358039823291298, x: 758.393484080608 },
    { pps: 0.0015358039823291298, x: 758.393484080608 },
    { pps: 0.002408620100011102, x: 1700.8787094211139 },
    { pps: 0.0022245485828248403, x: 1570.1299708535971 },
];

const CLAMP_IN = { pps: 0.05555555555555555, x: 45366 };
const CLAMP_OUT = { pps: 0.000019290123456790123, x: -584.0395833333333 };

describe('timeline wheel zoom', () => {
    let canvas: HTMLCanvasElement;
    let view: TimelineView;
    let store: TimelineStore;
    let release: () => void;

    beforeEach(async () => {
        installFrames();
        window.sessionStorage.clear();
        const { modules } = createMockModules();
        store = new TimelineStore({ modules, ui: createTestStoreUi(), openChapter: vi.fn() });
        release = store.start();
        await vi.waitFor(() => expect(store.status).toBe('ready'));
        canvas = createCanvas(1000, 600);
        view = new TimelineView(canvas, store, { timeManager: new TimeManager() });
        view.camera.set({ x: 1234.5, y: -40 });
    });

    afterEach(() => {
        view.destroy();
        canvas.remove();
        release();
        uninstallFrames();
    });

    const wheel = ({ sx, ...init }: TWheel): WheelEvent => {
        const e = new WheelEvent('wheel', { clientX: sx, clientY: 200, cancelable: true, ...init });
        canvas.dispatchEvent(e);
        return e;
    };

    it('keeps the factor per delta, the anchor, the clamping and the modifier handling', () => {
        const seen = SEQUENCE.map((w) => {
            const e = wheel(w);
            expect(e.defaultPrevented).toBe(true);
            expect(view.camera.y).toBe(-40);
            expect(view.camera.zoom).toBe(1);
            return { pps: store.uiState.pps, x: view.camera.x };
        });
        expect(seen).toEqual(EXPECTED);
    });

    it('clamps the time scale at both ends and keeps the anchor time while it can', () => {
        for (let i = 0; i < 40; i++) wheel({ sx: 400, deltaY: -300 });
        const inState = { pps: store.uiState.pps, x: view.camera.x };
        for (let i = 0; i < 60; i++) wheel({ sx: 600, deltaY: 300 });
        const outState = { pps: store.uiState.pps, x: view.camera.x };
        expect(inState).toEqual(CLAMP_IN);
        expect(outState).toEqual(CLAMP_OUT);
    });
});
