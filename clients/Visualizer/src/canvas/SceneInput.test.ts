import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scene } from './Scene';
import type { ISceneInteraction } from './SceneInput';
import { createCanvas, drag, fire, flushFrames, installFrames, key, uninstallFrames } from './__tests__/helpers';

let scene: Scene;
let canvas: HTMLCanvasElement;

beforeEach(() => {
    installFrames();
    canvas = createCanvas();
    scene = new Scene(canvas);
});

afterEach(() => {
    scene.destroy();
    canvas.remove();
    uninstallFrames();
});

const wheel = (init: WheelEventInit): WheelEvent => {
    const e = new WheelEvent('wheel', { clientX: 200, clientY: 100, cancelable: true, ...init });
    canvas.dispatchEvent(e);
    return e;
};

describe('SceneInput', () => {
    it('turns the wheel delta into a zoom factor per delta mode, clamped to ±300', () => {
        wheel({ deltaY: -100 });
        expect(scene.camera.zoom).toBeCloseTo(Math.exp(0.15), 12);
        scene.camera.set({ zoom: 1, x: 0, y: 0 });
        wheel({ deltaY: -3, deltaMode: 1 });
        expect(scene.camera.zoom).toBeCloseTo(Math.exp(48 * 0.0015), 12);
        scene.camera.set({ zoom: 1, x: 0, y: 0 });
        wheel({ deltaY: 1, deltaMode: 2 });
        expect(scene.camera.zoom).toBeCloseTo(Math.exp(-300 * 0.0015), 12);
        scene.camera.set({ zoom: 1, x: 0, y: 0 });
        wheel({ deltaY: -5000, ctrlKey: true });
        expect(scene.camera.zoom).toBeCloseTo(Math.exp(300 * 0.0015), 12);
    });

    it('a zero delta is swallowed without zooming; wheelZoom off leaves the event alone', () => {
        const zero = wheel({ deltaY: 0, deltaX: 40 });
        expect(zero.defaultPrevented).toBe(true);
        expect(scene.camera.zoom).toBe(1);
        scene.input.wheelZoom = false;
        const off = wheel({ deltaY: -100 });
        expect(off.defaultPrevented).toBe(false);
        expect(scene.camera.zoom).toBe(1);
    });

    it('axisZoom gets the anchor on its axis and the factor, and leaves the camera zoom alone', () => {
        const zoomAt = vi.fn();
        scene.input.axisZoom = { axis: 'y', zoomAt };
        const e = wheel({ deltaY: -100, ctrlKey: true });
        expect(e.defaultPrevented).toBe(true);
        expect(zoomAt).toHaveBeenCalledWith(100, Math.exp(0.15));
        expect(scene.camera.state).toEqual({ x: 0, y: 0, zoom: 1 });
        wheel({ deltaY: 0 });
        expect(zoomAt).toHaveBeenCalledTimes(1);
    });

    it('pans only past the click tolerance, with the left or middle button', () => {
        drag(canvas, [100, 100], [103, 101]);
        expect(scene.camera.state).toEqual({ x: 0, y: 0, zoom: 1 });
        drag(canvas, [100, 100], [80, 100], 4, {});
        expect(scene.camera.x).toBeCloseTo(20);
        fire(canvas, 'pointerdown', 100, 100, { button: 1 });
        fire(canvas, 'pointermove', 100, 140, { button: 1 });
        fire(canvas, 'pointerup', 100, 140, { button: 1 });
        expect(scene.camera.y).toBeCloseTo(-40);
        scene.input.dragPan = false;
        drag(canvas, [100, 100], [0, 0]);
        expect(scene.camera.y).toBeCloseTo(-40);
    });

    it('an interaction that captures the press gets the gesture instead of the pan, highest priority first', () => {
        const low: ISceneInteraction = { priority: 1, onPointerDown: vi.fn(() => true), onPointerMove: vi.fn() };
        const high: ISceneInteraction = {
            priority: 100,
            onPointerDown: vi.fn((e) => e.screen.x < 50),
            onPointerMove: vi.fn(),
            onPointerUp: vi.fn(),
        };
        const offLow = scene.addInteraction(low);
        scene.addInteraction(high);
        drag(canvas, [10, 10], [30, 30]);
        expect(high.onPointerMove).toHaveBeenCalledTimes(4);
        expect(high.onPointerUp).toHaveBeenCalledTimes(1);
        expect(low.onPointerDown).not.toHaveBeenCalled();
        drag(canvas, [100, 10], [130, 30]);
        expect(low.onPointerMove).toHaveBeenCalled();
        expect(scene.camera.state).toEqual({ x: 0, y: 0, zoom: 1 });
        offLow();
        drag(canvas, [100, 10], [130, 10]);
        expect(scene.camera.x).toBeCloseTo(-30);
    });

    it('a click runs onClick only when the press did not move', () => {
        const onClick = vi.fn(() => true);
        scene.addInteraction({ onPointerDown: () => true, onClick });
        drag(canvas, [10, 10], [60, 60]);
        expect(onClick).not.toHaveBeenCalled();
        fire(canvas, 'pointerdown', 10, 10);
        fire(canvas, 'pointerup', 10, 10);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('other buttons reach onPointerDown only for interactions that list them; capture exposes the owner', () => {
        const primary: ISceneInteraction = { onPointerDown: vi.fn(() => true) };
        const owner: ISceneInteraction = { priority: -1, buttons: [0, 2], onPointerDown: vi.fn(() => true) };
        scene.addInteraction(primary);
        scene.addInteraction(owner);
        const down = fire(canvas, 'pointerdown', 10, 10, { button: 2 });
        expect(down.defaultPrevented).toBe(true);
        expect(primary.onPointerDown).not.toHaveBeenCalled();
        expect(owner.onPointerDown).toHaveBeenCalledTimes(1);
        expect(scene.input.capture).toBe(owner);
        fire(canvas, 'pointerup', 10, 10, { button: 2 });
        expect(scene.input.capture).toBeNull();
        fire(canvas, 'pointerdown', 10, 10, { button: 1 });
        fire(canvas, 'pointermove', 10, 40, { button: 1 });
        fire(canvas, 'pointerup', 10, 40, { button: 1 });
        expect(owner.onPointerDown).toHaveBeenCalledTimes(1);
        expect(scene.camera.y).toBeCloseTo(-30);
    });

    it('onWheel can consume the wheel before the zoom; onPointerLeave runs when no press is held', () => {
        const onPointerLeave = vi.fn();
        scene.addInteraction({ onWheel: (e) => e.shiftKey, onPointerLeave });
        const consumed = wheel({ deltaY: -100, shiftKey: true });
        expect(consumed.defaultPrevented).toBe(true);
        expect(scene.camera.zoom).toBe(1);
        wheel({ deltaY: -100 });
        expect(scene.camera.zoom).toBeGreaterThan(1);
        fire(canvas, 'pointerleave', 0, 0);
        expect(onPointerLeave).toHaveBeenCalledTimes(1);
        fire(canvas, 'pointerdown', 10, 10);
        fire(canvas, 'pointerleave', 0, 0);
        expect(onPointerLeave).toHaveBeenCalledTimes(1);
        fire(canvas, 'pointerup', 10, 10);
    });

    it('keyboard pan moves panSpeed world px per second at zoom 1, and respects keyboardPan and modifiers', () => {
        key('keydown', 'KeyD', 'd');
        flushFrames(1);
        expect(scene.camera.x).toBeCloseTo(600 / 60);
        flushFrames(1, 50);
        expect(scene.camera.x).toBeCloseTo(10 + 30);
        key('keyup', 'KeyD', 'd');
        flushFrames(3);
        const x = scene.camera.x;

        scene.input.keyboardPan = false;
        key('keydown', 'KeyD', 'd');
        flushFrames(3);
        expect(scene.camera.x).toBe(x);

        scene.input.keyboardPan = true;
        const e = new KeyboardEvent('keydown', { code: 'KeyD', key: 'd', ctrlKey: true, cancelable: true });
        window.dispatchEvent(e);
        flushFrames(3);
        expect(scene.camera.x).toBe(x);
        expect(e.defaultPrevented).toBe(false);
    });

    it('a handled onKeyDown wins over keyboard pan', () => {
        scene.addInteraction({ onKeyDown: (e) => e.code === 'KeyD' });
        const e = key('keydown', 'KeyD', 'd');
        flushFrames(3);
        expect(e.defaultPrevented).toBe(true);
        expect(scene.camera.x).toBe(0);
    });
});
