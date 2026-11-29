import { Camera } from './Camera';
import { Emitter } from './Emitter';
import { rectsIntersect } from './geometry';
import { SceneInput, type ISceneInteraction, type TPointerInfo, type TSceneInputOptions } from './SceneInput';
import { SceneRenderLoop, type TRenderLoopOptions } from './SceneRenderLoop';
import type { Shape } from './shapes/Shape';
import type { TRectEdge } from './shapes/RectShape';
import type { TPoint, TSize } from './types';

export type TChangeKind = 'move' | 'resize' | 'vertex-move' | 'vertex-add' | 'vertex-remove';

export type TSceneEvents = {
    select: { shape: Shape | null; previous: Shape | null };
    // drags stream `final: false` and end with one `final: true`; persist on `final`
    change: { shape: Shape; kind: TChangeKind; final: boolean; vertexIndex?: number; edge?: TRectEdge };
    action: TPointerInfo & { shape: Shape };
    hover: TPointerInfo & { shape: Shape | null; previous: Shape | null };
    pointermove: TPointerInfo & { shape: Shape | null };
    create: { shape: Shape; tool: string };
    add: { shape: Shape };
    remove: { shape: Shape };
    editable: { editable: boolean };
};

export type TDrawHook = (ctx: CanvasRenderingContext2D, scene: Scene) => void;

type TDrawPhase = 'before' | 'after' | 'screen';

export class Layer {
    readonly shapes: Shape[] = [];
    private _zIndex: number;
    private _visible = true;
    private _interactive = true;

    constructor(
        readonly name: string,
        private readonly scene: Scene,
        zIndex = 0
    ) {
        this._zIndex = zIndex;
    }

    get zIndex(): number {
        return this._zIndex;
    }
    set zIndex(z: number) {
        this._zIndex = z;
        this.scene.markOrderDirty();
        this.scene.invalidate();
    }
    get visible(): boolean {
        return this._visible;
    }
    set visible(v: boolean) {
        this._visible = v;
        this.scene.invalidate();
    }
    get interactive(): boolean {
        return this._interactive;
    }
    set interactive(v: boolean) {
        this._interactive = v;
    }
}

export type TSceneOptions = TSceneInputOptions &
    TRenderLoopOptions & {
        camera?: Camera;
        editable?: boolean;
        hitTolerance?: number;
    };

export class Scene {
    readonly canvas: HTMLCanvasElement;
    readonly camera: Camera;
    readonly events = new Emitter<TSceneEvents>();
    readonly loop: SceneRenderLoop;
    readonly input: SceneInput;

    hitTolerance: number;

    private _editable: boolean;
    private readonly layers = new Map<string, Layer>();
    private sortedLayers: Layer[] = [];
    private orderDirty = true;
    private hooks: Record<TDrawPhase, TDrawHook[]> = { before: [], after: [], screen: [] };
    private cleanups: (() => void)[] = [];

    constructor(canvas: HTMLCanvasElement, options: TSceneOptions = {}) {
        this.canvas = canvas;
        this.camera = options.camera ?? new Camera();
        this._editable = options.editable ?? true;
        this.hitTolerance = options.hitTolerance ?? 4;
        this.loop = new SceneRenderLoop(canvas, this.draw, options);
        this.layer('default');
        this.cleanups.push(this.camera.subscribe(() => this.invalidate()));
        this.input = new SceneInput(this, this.loop, options);
        this.resize();
    }

    get ctx(): CanvasRenderingContext2D | null {
        return this.loop.ctx;
    }

    get background(): string | undefined {
        return this.loop.background;
    }
    set background(value: string | undefined) {
        this.loop.background = value;
        this.invalidate();
    }

    get editable(): boolean {
        return this._editable;
    }
    set editable(value: boolean) {
        if (value === this._editable) return;
        this._editable = value;
        this.events.emit('editable', { editable: value });
        this.invalidate();
    }

    get size(): TSize {
        return this.loop.size;
    }

    resize(size?: TSize): void {
        this.loop.resize(size);
    }

    layer(name: string, zIndex?: number): Layer {
        let layer = this.layers.get(name);
        if (!layer) {
            layer = new Layer(name, this, zIndex ?? this.layers.size);
            this.layers.set(name, layer);
            this.orderDirty = true;
        } else if (zIndex !== undefined && layer.zIndex !== zIndex) {
            layer.zIndex = zIndex;
        }
        return layer;
    }

    add<T extends Shape>(shape: T, layerName = 'default'): T {
        if (shape.host && shape.host !== this) throw new Error(`Shape ${shape.id} already belongs to another scene`);
        if (shape.host === this) this.remove(shape);
        this.layer(layerName).shapes.push(shape);
        shape.host = this;
        shape.layerName = layerName;
        this.orderDirty = true;
        this.events.emit('add', { shape });
        this.invalidate();
        return shape;
    }

    remove(shape: Shape): void {
        if (shape.host !== this || !shape.layerName) return;
        const layer = this.layers.get(shape.layerName);
        const i = layer?.shapes.indexOf(shape) ?? -1;
        if (layer && i >= 0) layer.shapes.splice(i, 1);
        detach(shape);
        this.input.forget(shape);
        this.events.emit('remove', { shape });
        this.invalidate();
    }

    clear(layerName?: string): void {
        const layers = layerName ? [this.layers.get(layerName)] : [...this.layers.values()];
        for (const layer of layers) for (const s of [...(layer?.shapes ?? [])]) this.remove(s);
    }

    getShape(id: string): Shape | undefined {
        for (const layer of this.layers.values()) {
            const s = layer.shapes.find((sh) => sh.id === id);
            if (s) return s;
        }
        return undefined;
    }

    getShapes(): Shape[] {
        return this.orderedLayers().flatMap((l) => l.shapes);
    }

    has(shape: Shape): boolean {
        return shape.host === this;
    }

    hitTest(world: TPoint, filter?: (s: Shape) => boolean): Shape | null {
        const tol = this.camera.screenToWorldDistance(this.hitTolerance);
        const layers = this.orderedLayers();
        for (let li = layers.length - 1; li >= 0; li--) {
            const layer = layers[li];
            if (!layer.visible || !layer.interactive) continue;
            for (let i = layer.shapes.length - 1; i >= 0; i--) {
                const s = layer.shapes[i];
                if (!s.visible || !s.interactive) continue;
                if (filter && !filter(s)) continue;
                if (s.hitTest(world, tol)) return s;
            }
        }
        return null;
    }

    markOrderDirty(): void {
        this.orderDirty = true;
    }

    private orderedLayers(): Layer[] {
        if (this.orderDirty) {
            this.sortedLayers = [...this.layers.values()].sort((a, b) => a.zIndex - b.zIndex);
            for (const l of this.sortedLayers) {
                l.shapes.sort((a, b) => a.zIndex - b.zIndex);
            }
            this.orderDirty = false;
        }
        return this.sortedLayers;
    }

    addInteraction(interaction: ISceneInteraction): () => void {
        return this.input.addInteraction(interaction);
    }

    // `before`/`after` draw in world space around the layers (below overlays); `screen` last, in CSS px
    addDrawHook(hook: TDrawHook, phase: TDrawPhase = 'after'): () => void {
        this.hooks[phase].push(hook);
        this.invalidate();
        return () => {
            this.hooks[phase] = this.hooks[phase].filter((h) => h !== hook);
            this.invalidate();
        };
    }

    clientToScreen(clientX: number, clientY: number): TPoint {
        const r = this.canvas.getBoundingClientRect();
        return { x: clientX - r.left, y: clientY - r.top };
    }

    screenToWorld(p: TPoint): TPoint {
        return this.camera.screenToWorld(p);
    }

    worldToScreen(p: TPoint): TPoint {
        return this.camera.worldToScreen(p);
    }

    centerOn(world: TPoint): void {
        this.camera.centerOn(world, this.size);
    }

    viewCenter(): TPoint {
        const { width, height } = this.size;
        return this.camera.screenToWorld({ x: width / 2, y: height / 2 });
    }

    invalidate(): void {
        this.loop.invalidate();
    }

    renderNow(): void {
        this.loop.renderNow();
    }

    private draw = (ctx: CanvasRenderingContext2D): void => {
        ctx.save();
        this.camera.applyTo(ctx);
        for (const h of this.hooks.before) h(ctx, this);
        const zoom = this.camera.zoom;
        const visible = this.camera.visibleRect(this.loop.size);
        const cull = visible.width > 0 && visible.height > 0;
        // so strokes, labels and arrowheads just outside the view still draw
        const slack = 50 / zoom;
        const view = {
            x: visible.x - slack,
            y: visible.y - slack,
            width: visible.width + slack * 2,
            height: visible.height + slack * 2,
        };
        const hovered = this.input.hovered;
        for (const layer of this.orderedLayers()) {
            if (!layer.visible) continue;
            for (const shape of layer.shapes) {
                if (!shape.visible) continue;
                if (cull && !rectsIntersect(shape.getBounds(), view)) continue;
                shape.draw(ctx, { camera: this.camera, zoom, hovered: shape === hovered });
            }
        }
        for (const h of this.hooks.after) h(ctx, this);
        for (const i of this.input.interactions) i.drawOverlay?.(ctx, this);
        ctx.restore();
        for (const h of this.hooks.screen) h(ctx, this);
    };

    get isDestroyed(): boolean {
        return this.loop.isDestroyed;
    }

    destroy(): void {
        if (this.loop.isDestroyed) return;
        this.loop.destroy();
        this.input.destroy();
        for (const c of this.cleanups.splice(0)) c();
        for (const layer of this.layers.values()) {
            layer.shapes.forEach(detach);
            layer.shapes.length = 0;
        }
        this.events.clear();
    }
}

const detach = (shape: Shape): void => {
    shape.host = null;
    shape.layerName = null;
    shape.hovered = false;
};
