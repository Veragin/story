import { clamp } from './geometry';
import { isTypingTarget } from './input';
import type { Scene } from './Scene';
import type { SceneRenderLoop } from './SceneRenderLoop';
import type { Shape } from './shapes/Shape';
import type { TPoint } from './types';

export type TPointerInfo = { world: TPoint; screen: TPoint; client: TPoint };

export type TScenePointerEvent = TPointerInfo & {
    button: number;
    shiftKey: boolean;
    ctrlKey: boolean;
    altKey: boolean;
    metaKey: boolean;
    hit: Shape | null;
    // world units
    tolerance: number;
    native: MouseEvent;
};

// highest `priority` first; `true` from `onPointerDown` captures the gesture and suppresses panning
export interface ISceneInteraction {
    priority?: number;
    // mouse buttons whose press reaches `onPointerDown`; primary only when omitted
    buttons?: readonly number[];
    onPointerDown?(e: TScenePointerEvent): boolean;
    onPointerMove?(e: TScenePointerEvent): void;
    onPointerUp?(e: TScenePointerEvent): void;
    onHover?(e: TScenePointerEvent): void;
    onPointerLeave?(): void;
    onClick?(e: TScenePointerEvent): boolean;
    onDoubleClick?(e: TScenePointerEvent): boolean;
    onContextMenu?(e: TScenePointerEvent): boolean;
    onKeyDown?(e: KeyboardEvent): boolean;
    onWheel?(e: WheelEvent): boolean;
    getCursor?(e: TScenePointerEvent): string | undefined;
    drawOverlay?(ctx: CanvasRenderingContext2D, scene: Scene): void;
}

// the wheel scales one axis through `zoomAt` instead of the camera's zoom
export type TAxisZoom = {
    axis: 'x' | 'y';
    zoomAt: (anchor: number, factor: number) => void;
};

export type TSceneInputOptions = {
    keyboardPan?: boolean;
    panSpeed?: number;
    dragPan?: boolean;
    wheelZoom?: boolean;
    axisZoom?: TAxisZoom;
    wheelSensitivity?: number;
    clickTolerance?: number;
    keyboardTarget?: Window | HTMLElement;
};

const PAN_KEYS: Record<string, TPoint> = {
    KeyW: { x: 0, y: -1 },
    ArrowUp: { x: 0, y: -1 },
    KeyS: { x: 0, y: 1 },
    ArrowDown: { x: 0, y: 1 },
    KeyA: { x: -1, y: 0 },
    ArrowLeft: { x: -1, y: 0 },
    KeyD: { x: 1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
};

const MAX_WHEEL_DELTA = 300;
const PRIMARY_BUTTON: readonly number[] = [0];

type TPress = {
    button: number;
    start: TPoint;
    last: TPoint;
    moved: boolean;
    captured: ISceneInteraction | null;
    panning: boolean;
};

const wheelZoomFactor = (e: WheelEvent, sensitivity: number): number | null => {
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const delta = clamp(e.deltaY * unit, -MAX_WHEEL_DELTA, MAX_WHEEL_DELTA);
    return delta === 0 ? null : Math.exp(-delta * sensitivity);
};

export class SceneInput {
    dragPan: boolean;
    wheelZoom: boolean;
    axisZoom: TAxisZoom | undefined;
    panSpeed: number;
    wheelSensitivity: number;
    clickTolerance: number;
    keyboardPan: boolean;

    private _interactions: ISceneInteraction[] = [];
    private press: TPress | null = null;
    private heldKeys = new Set<string>();
    private lastTick: number | null = null;
    private _hovered: Shape | null = null;
    private lastPointer: TPointerInfo | null = null;
    private cleanups: (() => void)[] = [];

    constructor(
        private readonly scene: Scene,
        private readonly loop: SceneRenderLoop,
        options: TSceneInputOptions = {}
    ) {
        this.dragPan = options.dragPan ?? true;
        this.wheelZoom = options.wheelZoom ?? true;
        this.axisZoom = options.axisZoom;
        this.panSpeed = options.panSpeed ?? 600;
        this.wheelSensitivity = options.wheelSensitivity ?? 0.0015;
        this.clickTolerance = options.clickTolerance ?? 4;
        this.keyboardPan = options.keyboardPan ?? true;

        const canvas = scene.canvas;
        this.listenElement(canvas, 'pointerdown', this.handlePointerDown);
        this.listenElement(canvas, 'pointermove', this.handleCanvasPointerMove);
        this.listenElement(canvas, 'pointerleave', this.handlePointerLeave);
        this.listenElement(canvas, 'dblclick', this.handleDoubleClick);
        this.listenElement(canvas, 'contextmenu', this.handleContextMenu);
        this.listenElement(canvas, 'wheel', this.handleWheel, { passive: false });
        const keyTarget = options.keyboardTarget ?? window;
        if (keyTarget instanceof HTMLElement) {
            this.listenElement(keyTarget, 'keydown', this.handleKeyDown);
            this.listenElement(keyTarget, 'keyup', this.handleKeyUp);
        } else {
            this.listenWindow(keyTarget, 'keydown', this.handleKeyDown);
            this.listenWindow(keyTarget, 'keyup', this.handleKeyUp);
        }
        this.listenWindow(window, 'blur', this.handleBlur);
        this.cleanups.push(loop.addFrameStep(this.keyboardPanStep));
        if (canvas.style.touchAction === '') canvas.style.touchAction = 'none';
    }

    get interactions(): readonly ISceneInteraction[] {
        return this._interactions;
    }

    get hovered(): Shape | null {
        return this._hovered;
    }

    get capture(): ISceneInteraction | null {
        return this.press?.captured ?? null;
    }

    addInteraction(interaction: ISceneInteraction): () => void {
        this._interactions.push(interaction);
        this._interactions.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
        this.scene.invalidate();
        return () => {
            this._interactions = this._interactions.filter((i) => i !== interaction);
            if (this.press?.captured === interaction) this.press.captured = null;
            this.scene.invalidate();
        };
    }

    forget(shape: Shape): void {
        if (this._hovered === shape) this._hovered = null;
    }

    destroy(): void {
        this.endPress();
        for (const c of this.cleanups.splice(0)) c();
        this._interactions = [];
        this.heldKeys.clear();
    }

    private listenElement<K extends keyof HTMLElementEventMap>(
        target: HTMLElement,
        type: K,
        handler: (e: HTMLElementEventMap[K]) => void,
        options?: AddEventListenerOptions
    ): void {
        target.addEventListener(type, handler, options);
        this.cleanups.push(() => target.removeEventListener(type, handler, options));
    }

    private listenWindow<K extends keyof WindowEventMap>(
        target: Window,
        type: K,
        handler: (e: WindowEventMap[K]) => void
    ): void {
        target.addEventListener(type, handler);
        this.cleanups.push(() => target.removeEventListener(type, handler));
    }

    private keyboardPanStep = (time: number): boolean => {
        if (this.heldKeys.size === 0) {
            this.lastTick = null;
            return false;
        }
        const dt = this.lastTick === null ? 1 / 60 : Math.min(0.1, (time - this.lastTick) / 1000);
        this.lastTick = time;
        this.applyKeyboardPan(dt);
        return true;
    };

    private applyKeyboardPan(dt: number): void {
        let dx = 0;
        let dy = 0;
        for (const code of this.heldKeys) {
            dx += PAN_KEYS[code].x;
            dy += PAN_KEYS[code].y;
        }
        if (dx === 0 && dy === 0) return;
        const camera = this.scene.camera;
        const step = (this.panSpeed * dt) / camera.zoom;
        camera.panByWorld(Math.sign(dx) * step, Math.sign(dy) * step);
    }

    private toPointerEvent(e: MouseEvent, withHit = true): TScenePointerEvent {
        const scene = this.scene;
        const screen = scene.clientToScreen(e.clientX, e.clientY);
        const world = scene.camera.screenToWorld(screen);
        return {
            screen,
            world,
            client: { x: e.clientX, y: e.clientY },
            button: e.button,
            shiftKey: e.shiftKey,
            ctrlKey: e.ctrlKey,
            altKey: e.altKey,
            metaKey: e.metaKey,
            hit: withHit ? scene.hitTest(world) : null,
            tolerance: scene.camera.screenToWorldDistance(scene.hitTolerance),
            native: e,
        };
    }

    private handlePointerDown = (e: PointerEvent): void => {
        if (this.press) return;
        const pe = this.toPointerEvent(e);
        const captured =
            this._interactions.find((i) => (i.buttons ?? PRIMARY_BUTTON).includes(e.button) && i.onPointerDown?.(pe)) ??
            null;
        if (!captured && e.button === 2) return; // right button → contextmenu handler
        const panning = !captured && this.dragPan && (e.button === 0 || e.button === 1);
        if (!captured && !panning) return;
        // preventDefault also stops focus moving, so blur inputs by hand or keyboard panning stays off
        e.preventDefault();
        const active = document.activeElement;
        if (active instanceof HTMLElement && isTypingTarget(active)) active.blur();
        this.press = { button: e.button, start: pe.screen, last: pe.screen, moved: false, captured, panning };
        window.addEventListener('pointermove', this.handleWindowPointerMove);
        window.addEventListener('pointerup', this.handleWindowPointerUp);
        window.addEventListener('pointercancel', this.handleWindowPointerUp);
        this.setCursor(captured ? this.scene.canvas.style.cursor : 'grabbing');
    };

    private handleWindowPointerMove = (e: PointerEvent): void => {
        const press = this.press;
        if (!press) return;
        const pe = this.toPointerEvent(e, false);
        if (
            !press.moved &&
            Math.hypot(pe.screen.x - press.start.x, pe.screen.y - press.start.y) > this.clickTolerance
        ) {
            press.moved = true;
        }
        if (press.captured) {
            press.captured.onPointerMove?.(pe);
        } else if (press.panning && press.moved) {
            this.scene.camera.panByScreen(pe.screen.x - press.last.x, pe.screen.y - press.last.y);
        }
        press.last = pe.screen;
    };

    private handleWindowPointerUp = (e: PointerEvent): void => {
        const press = this.press;
        if (!press) return;
        this.endPress();
        const pe = this.toPointerEvent(e);
        press.captured?.onPointerUp?.(pe);
        if (!press.moved && press.button === 0 && e.type === 'pointerup') {
            this._interactions.some((i) => i.onClick?.(pe));
        }
        this.updateHover(pe);
    };

    private endPress(): void {
        this.press = null;
        window.removeEventListener('pointermove', this.handleWindowPointerMove);
        window.removeEventListener('pointerup', this.handleWindowPointerUp);
        window.removeEventListener('pointercancel', this.handleWindowPointerUp);
    }

    private handleCanvasPointerMove = (e: PointerEvent): void => {
        if (this.press) return; // handled by the window listener
        const pe = this.toPointerEvent(e);
        for (const i of this._interactions) i.onHover?.(pe);
        this.updateHover(pe);
    };

    private updateHover(pe: TScenePointerEvent): void {
        const info: TPointerInfo = { world: pe.world, screen: pe.screen, client: pe.client };
        this.lastPointer = info;
        const shape = pe.hit;
        if (shape !== this._hovered) {
            const previous = this._hovered;
            if (previous) previous.hovered = false;
            if (shape) shape.hovered = true;
            this._hovered = shape;
            this.scene.events.emit('hover', { ...info, shape, previous });
            if (previous?.hoverStyle || shape?.hoverStyle) this.scene.invalidate();
        }
        this.scene.events.emit('pointermove', { ...info, shape });
        let cursor: string | undefined;
        for (const i of this._interactions) {
            cursor = i.getCursor?.(pe);
            if (cursor) break;
        }
        this.setCursor(cursor ?? shape?.cursor ?? 'default');
    }

    private handlePointerLeave = (): void => {
        if (this.press) return;
        for (const i of this._interactions) i.onPointerLeave?.();
        if (this._hovered) {
            const previous = this._hovered;
            previous.hovered = false;
            this._hovered = null;
            const info = this.lastPointer ?? { world: { x: 0, y: 0 }, screen: { x: 0, y: 0 }, client: { x: 0, y: 0 } };
            this.scene.events.emit('hover', { ...info, shape: null, previous });
            if (previous.hoverStyle) this.scene.invalidate();
        }
        this.setCursor('default');
    };

    private handleDoubleClick = (e: MouseEvent): void => {
        const pe = this.toPointerEvent(e);
        if (this._interactions.some((i) => i.onDoubleClick?.(pe))) return;
        const shape = pe.hit;
        if (!shape) return;
        shape.onAction?.(shape);
        this.scene.events.emit('action', { shape, world: pe.world, screen: pe.screen, client: pe.client });
    };

    private handleContextMenu = (e: MouseEvent): void => {
        e.preventDefault();
        const pe = this.toPointerEvent(e);
        this._interactions.some((i) => i.onContextMenu?.(pe));
    };

    private handleWheel = (e: WheelEvent): void => {
        if (this._interactions.some((i) => i.onWheel?.(e))) {
            e.preventDefault();
            return;
        }
        if (!this.wheelZoom) return;
        e.preventDefault();
        const factor = wheelZoomFactor(e, this.wheelSensitivity);
        if (factor === null) return;
        const anchor = this.scene.clientToScreen(e.clientX, e.clientY);
        if (this.axisZoom) this.axisZoom.zoomAt(anchor[this.axisZoom.axis], factor);
        else this.scene.camera.zoomAt(anchor, factor);
    };

    private handleKeyDown = (e: KeyboardEvent): void => {
        if (isTypingTarget(e.target)) return;
        if (this._interactions.some((i) => i.onKeyDown?.(e))) {
            e.preventDefault();
            return;
        }
        if (!this.keyboardPan || e.ctrlKey || e.metaKey || e.altKey) return;
        if (!(e.code in PAN_KEYS)) return;
        e.preventDefault();
        this.heldKeys.add(e.code);
        this.loop.schedule();
    };

    private handleKeyUp = (e: KeyboardEvent): void => {
        this.heldKeys.delete(e.code);
    };

    private handleBlur = (): void => {
        this.heldKeys.clear();
    };

    private setCursor(cursor: string): void {
        const canvas = this.scene.canvas;
        if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
    }
}
