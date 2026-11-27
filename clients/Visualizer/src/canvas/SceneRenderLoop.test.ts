import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneRenderLoop } from './SceneRenderLoop';
import { createCanvas, flushFrames, installFrames, pendingFrames, uninstallFrames } from './__tests__/helpers';

type TCall = { name: string; args: unknown[] };

const callsOf = (ctx: CanvasRenderingContext2D | null): TCall[] => {
    const calls: unknown = ctx && Reflect.get(ctx, '__calls');
    return Array.isArray(calls) ? calls : [];
};

let canvas: HTMLCanvasElement;

beforeEach(() => {
    installFrames();
    canvas = createCanvas(100, 50);
});

afterEach(() => {
    canvas.remove();
    uninstallFrames();
});

describe('SceneRenderLoop', () => {
    it('renders once per frame, however often it is invalidated', () => {
        const render = vi.fn();
        const loop = new SceneRenderLoop(canvas, render);
        loop.invalidate();
        loop.invalidate();
        expect(pendingFrames()).toBe(1);
        flushFrames();
        expect(render).toHaveBeenCalledTimes(1);
        flushFrames();
        expect(render).toHaveBeenCalledTimes(1);
        loop.destroy();
    });

    it('sizes the backing store by the pixel ratio and draws in CSS pixels', () => {
        const render = vi.fn();
        const loop = new SceneRenderLoop(canvas, render, { pixelRatio: 2, background: '#000' });
        loop.resize();
        expect(loop.size).toEqual({ width: 100, height: 50 });
        expect(canvas.width).toBe(200);
        flushFrames();
        const names = callsOf(loop.ctx).map((c) => c.name);
        expect(names).toEqual(['setTransform', 'fillRect', 'setTransform']);
        expect(callsOf(loop.ctx)[2].args).toEqual([2, 0, 0, 2, 0, 0]);
        expect(render).toHaveBeenCalledWith(loop.ctx);
        loop.destroy();
    });

    it('clears instead of filling without a background', () => {
        const loop = new SceneRenderLoop(canvas, () => {});
        loop.renderNow();
        expect(callsOf(loop.ctx).map((c) => c.name)).toContain('clearRect');
        loop.destroy();
    });

    it('keeps scheduling frames while a frame step asks for more', () => {
        const render = vi.fn();
        const loop = new SceneRenderLoop(canvas, render);
        let left = 3;
        const step = vi.fn(() => --left > 0);
        loop.addFrameStep(step);
        loop.renderNow();
        render.mockClear();
        loop.schedule();
        flushFrames(10);
        expect(step).toHaveBeenCalledTimes(3);
        expect(pendingFrames()).toBe(0);
        // `schedule` runs the steps without redrawing
        expect(render).not.toHaveBeenCalled();
        loop.destroy();
    });

    it('destroy cancels the pending frame and ignores later invalidations', () => {
        const render = vi.fn();
        const loop = new SceneRenderLoop(canvas, render);
        loop.invalidate();
        loop.destroy();
        expect(pendingFrames()).toBe(0);
        loop.invalidate();
        flushFrames();
        expect(render).not.toHaveBeenCalled();
        expect(loop.isDestroyed).toBe(true);
    });
});
