import {
    geometry,
    type ISceneInteraction,
    type RectShape,
    type Scene,
    type Shape,
    type TPoint,
    type TRect,
    type TScenePointerEvent,
} from '../../../canvas';
import type { TGraphShapeData } from './nodeStyles';

export interface IPassageGroupStore {
    readonly selectedIds: readonly string[];
    isSelected(passageId: string): boolean;
    select(passageId: string | null): void;
    toggleSelected(passageId: string): void;
    addToSelection(passageIds: readonly string[]): void;
    setPositions(points: Readonly<Record<string, TPoint>>): void;
}

type TPassageGroupOptions = {
    store: IPassageGroupStore;
    passageBoxes: () => ReadonlyMap<string, RectShape<TGraphShapeData>>;
    highlight: { color: string; width: number };
    // streams the dragged ids, then an empty set once the drop is committed
    onDrag: (passageIds: ReadonlySet<string>) => void;
    priority: number;
};

type TGesture =
    | { type: 'move'; passageId: string; startWorld: TPoint; origins: Map<string, TPoint> | null }
    | { type: 'marquee'; startWorld: TPoint; rect: TRect | null };

const MARQUEE_FILL = 'rgba(255, 209, 102, 0.08)';
const MARQUEE_DASH = [6, 4];

// Shift+click toggles a passage, Shift+drag on a passage or a multi-selection moves the group, Shift+drag elsewhere selects by rectangle.
export class PassageGroupSelection implements ISceneInteraction {
    readonly priority: number;
    private gesture: TGesture | null = null;

    constructor(
        private readonly scene: Scene,
        private readonly opts: TPassageGroupOptions
    ) {
        this.priority = opts.priority;
    }

    private get store(): IPassageGroupStore {
        return this.opts.store;
    }

    private passageIdOf(shape: Shape | null): string | null {
        return shape && this.opts.passageBoxes().get(shape.id) === shape ? shape.id : null;
    }

    onPointerDown(e: TScenePointerEvent): boolean {
        if (!this.scene.editable) return false;
        const passageId = this.passageIdOf(e.hit);
        const inGroup = passageId !== null && this.store.isSelected(passageId) && this.store.selectedIds.length > 1;
        if (passageId && (e.shiftKey || inGroup)) {
            this.gesture = { type: 'move', passageId, startWorld: e.world, origins: null };
            return true;
        }
        if (e.shiftKey && !e.hit) {
            this.gesture = { type: 'marquee', startWorld: e.world, rect: null };
            return true;
        }
        return false;
    }

    onPointerMove(e: TScenePointerEvent): void {
        const g = this.gesture;
        if (!g) return;
        const dx = e.world.x - g.startWorld.x;
        const dy = e.world.y - g.startWorld.y;
        if (g.type === 'marquee') {
            g.rect = geometry.normalizeRect({ x: g.startWorld.x, y: g.startWorld.y, width: dx, height: dy });
            this.scene.invalidate();
            return;
        }
        g.origins ??= this.startMove(g.passageId);
        const boxes = this.opts.passageBoxes();
        for (const [id, origin] of g.origins) boxes.get(id)?.setRect({ x: origin.x + dx, y: origin.y + dy });
        this.opts.onDrag(new Set(g.origins.keys()));
    }

    onPointerUp(): void {
        const g = this.gesture;
        this.gesture = null;
        if (g?.type === 'marquee') {
            this.scene.invalidate();
            if (g.rect) this.selectInside(g.rect);
        }
        if (g?.type === 'move' && g.origins) this.finishMove(g.origins);
    }

    onClick(e: TScenePointerEvent): boolean {
        // the single-selection controller holds nothing during a multi-selection, so it cannot clear it
        if (!e.shiftKey && !e.hit && this.store.selectedIds.length > 1) this.store.select(null);
        if (!e.shiftKey) return false;
        const passageId = this.passageIdOf(e.hit);
        if (passageId) this.store.toggleSelected(passageId);
        return true;
    }

    onKeyDown(e: KeyboardEvent): boolean {
        if (e.key !== 'Escape' || this.store.selectedIds.length < 2) return false;
        this.store.select(null);
        return true;
    }

    getCursor(e: TScenePointerEvent): string | undefined {
        return e.shiftKey && !e.hit && this.scene.editable ? 'crosshair' : undefined;
    }

    drawOverlay(ctx: CanvasRenderingContext2D, scene: Scene): void {
        const zoom = scene.camera.zoom;
        const { color, width } = this.opts.highlight;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = width / zoom;
        if (this.store.selectedIds.length > 1) {
            ctx.setLineDash([]);
            const boxes = this.opts.passageBoxes();
            for (const id of this.store.selectedIds) {
                const box = boxes.get(id);
                if (!box) continue;
                ctx.beginPath();
                box.tracePath(ctx);
                ctx.stroke();
            }
        }
        const rect = this.gesture?.type === 'marquee' ? this.gesture.rect : null;
        if (rect) {
            ctx.lineWidth = 1 / zoom;
            ctx.setLineDash(MARQUEE_DASH.map((d) => d / zoom));
            ctx.fillStyle = MARQUEE_FILL;
            ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
            ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
        }
        ctx.restore();
    }

    private startMove(passageId: string): Map<string, TPoint> {
        if (!this.store.isSelected(passageId)) this.store.addToSelection([passageId]);
        const boxes = this.opts.passageBoxes();
        const origins = new Map<string, TPoint>();
        for (const id of this.store.selectedIds) {
            const box = boxes.get(id);
            if (box) origins.set(id, { x: box.x, y: box.y });
        }
        return origins;
    }

    private finishMove(origins: Map<string, TPoint>): void {
        this.opts.onDrag(new Set());
        const boxes = this.opts.passageBoxes();
        const points: Record<string, TPoint> = {};
        for (const id of origins.keys()) {
            const box = boxes.get(id);
            if (box) points[id] = { x: box.x, y: box.y };
        }
        this.store.setPositions(points);
    }

    private selectInside(rect: TRect): void {
        const inside = [...this.opts.passageBoxes()]
            .filter(([, box]) => geometry.rectsIntersect(box.getBounds(), rect))
            .map(([id]) => id);
        this.store.addToSelection(inside);
    }
}
