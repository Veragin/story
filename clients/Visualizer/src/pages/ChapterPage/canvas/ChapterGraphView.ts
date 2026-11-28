import { reaction } from 'mobx';
import {
    Camera,
    isAnchor,
    isCameraState,
    LineShape,
    RectShape,
    Scene,
    SelectionController,
    type Shape,
    type TSceneEvents,
    type TScenePointerEvent,
} from '../../../canvas';
import { loadCamera, persistCamera } from '../../../core/persistedCamera';
import type { AiModule } from '../../../modules/AiModule/AiModule';
import { router } from '../../../shell';
import type { ChapterGraphStore } from '../ChapterGraphStore';
import { CAMERA_SAVE_MS, CHAPTER_UI_KEYS } from '../chapterTypes';
import { BOX } from './autoLayout';
import { isGhostId, type TGhostNode, type TGraphEdge, type TGraphNode } from './buildGraph';
import { hoverTooltip, type TGraphTooltip } from './graphTooltips';
import { PassageGroupSelection } from './PassageGroupSelection';
import {
    edgeStyle,
    GHOST_BOX_PROPS,
    ghostStyle,
    GRAPH_BACKGROUND,
    PASSAGE_BOX_PROPS,
    passageStyle,
    SELECTION_HIGHLIGHT,
    type TGraphShapeData,
} from './nodeStyles';

type TChapterGraphViewOptions = {
    ai: Pick<AiModule, 'suggest' | 'insertMention'>;
    onTooltip: (tooltip: TGraphTooltip) => void;
};

const TWO_WAY_OFFSET = 7;

export class ChapterGraphView {
    readonly camera: Camera;
    readonly scene: Scene;
    readonly selection: SelectionController;

    private readonly boxes = new Map<string, RectShape<TGraphShapeData>>();
    private readonly lines = new Map<string, LineShape<TGraphShapeData>>();
    private dragging: ReadonlySet<string> = new Set();
    private fitted: boolean;
    private readonly disposers: (() => void)[];

    constructor(
        readonly canvas: HTMLCanvasElement,
        readonly store: ChapterGraphStore,
        private readonly opts: TChapterGraphViewOptions
    ) {
        const cameraKey = CHAPTER_UI_KEYS.camera(store.chapterId);
        const savedCamera = loadCamera(cameraKey, isCameraState);
        this.fitted = savedCamera !== null;
        this.camera = new Camera({ ...(savedCamera ?? { x: -40, y: -40, zoom: 1 }), minZoom: 0.15, maxZoom: 3 });
        this.scene = new Scene(canvas, { camera: this.camera, background: GRAPH_BACKGROUND });
        this.scene.layer('edges', 0);
        this.scene.layer('boxes', 1);
        this.selection = new SelectionController(this.scene, { highlight: SELECTION_HIGHLIGHT });
        const group = new PassageGroupSelection(this.scene, {
            store,
            passageBoxes: this.passageBoxes,
            highlight: SELECTION_HIGHLIGHT,
            onDrag: this.handleGroupDrag,
            priority: 20,
        });

        this.disposers = [
            this.scene.addInteraction(group),
            this.scene.addInteraction({
                priority: 10,
                onPointerDown: this.selectOnPress,
                onClick: this.openOnClick,
            }),
            reaction(() => [store.graph, store.positions, store.selectedIds] as const, this.sync, {
                fireImmediately: true,
            }),
            persistCamera({
                key: cameraKey,
                delayMs: CAMERA_SAVE_MS,
                camera: this.camera,
                read: () => this.camera.state,
                onRelease: 'save',
            }),
            this.scene.events.on('select', this.handleSelect),
            this.scene.events.on('change', this.handleChange),
            this.scene.events.on('action', this.handleAction),
            this.scene.events.on('pointermove', ({ shape, screen }) =>
                this.opts.onTooltip(hoverTooltip(this.dataOf(shape), screen))
            ),
            this.scene.events.on('hover', ({ shape }) => {
                if (!shape) this.opts.onTooltip(null);
            }),
        ];
    }

    destroy(): void {
        for (const d of this.disposers.splice(0)) d();
        this.selection.destroy();
        this.scene.destroy();
    }

    private dataOf(shape: Shape | null): TGraphShapeData | undefined {
        return shape ? this.boxes.get(shape.id)?.data : undefined;
    }

    // Twine-like: pressing an unselected box selects it, so the same gesture drags it.
    private selectOnPress = (e: TScenePointerEvent): boolean => {
        if (e.button === 0 && this.scene.editable && e.hit?.selectable && e.hit !== this.selection.selected) {
            this.selection.select(e.hit);
        }
        return false;
    };

    // only fires for a press released without moving, so drags never open the editor
    private openOnClick = (e: TScenePointerEvent): boolean => {
        const data = this.dataOf(e.hit);
        if (data?.kind !== 'passage') return false;
        const { ai } = this.opts;
        if (ai.suggest.awaitingPassage) ai.insertMention('passage', data.node.id);
        else this.store.openEditor(data.node.id);
        return false;
    };

    private sync = (): void => {
        const { nodes, ghosts, edges } = this.store.graph;
        const alive = new Set<string>();
        for (const node of nodes) {
            alive.add(node.id);
            this.syncPassage(node);
        }
        for (const ghost of ghosts) {
            alive.add(ghost.id);
            this.syncGhost(ghost);
        }
        for (const [id, box] of this.boxes) {
            if (!alive.has(id)) {
                this.scene.remove(box);
                this.boxes.delete(id);
            }
        }
        this.syncEdges(edges);

        // selection follows the store (restored from ui-state, set by dialogs)
        const selectedId = this.store.selectedId;
        const wanted = selectedId ? (this.boxes.get(selectedId) ?? null) : null;
        if (this.selection.selected !== wanted) this.selection.select(wanted);
        this.scene.invalidate();

        this.applyOffsets();
        if (!this.fitted && nodes.length > 0) {
            this.fitted = true;
            this.fitView();
        }
    };

    private syncPassage(node: TGraphNode): void {
        const p = this.store.positions[node.id] ?? { x: 0, y: 0 };
        const style = passageStyle(node);
        const box = this.boxes.get(node.id);
        if (box) {
            box.update(style);
            if (!this.dragging.has(node.id) && (box.x !== p.x || box.y !== p.y)) box.setRect({ x: p.x, y: p.y });
            return;
        }
        const shape = new RectShape<TGraphShapeData>({
            id: node.id,
            x: p.x,
            y: p.y,
            width: BOX.width,
            height: BOX.height,
            ...PASSAGE_BOX_PROPS,
            ...style,
        });
        this.boxes.set(node.id, this.scene.add(shape, 'boxes'));
    }

    private syncGhost(ghost: TGhostNode): void {
        const p = this.store.positions[ghost.id] ?? { x: 0, y: 0 };
        const style = ghostStyle(ghost);
        const box = this.boxes.get(ghost.id);
        if (box) {
            box.update(style);
            box.setRect({ x: p.x, y: p.y });
            return;
        }
        const shape = new RectShape<TGraphShapeData>({
            id: ghost.id,
            x: p.x,
            y: p.y,
            width: BOX.width,
            height: BOX.height / 2,
            cursor: ghost.resolved ? 'pointer' : undefined,
            ...GHOST_BOX_PROPS,
            ...style,
        });
        this.boxes.set(ghost.id, this.scene.add(shape, 'boxes'));
    }

    private syncEdges(edges: TGraphEdge[]): void {
        const live = new Set<string>();
        for (const edge of edges) {
            const from = this.boxes.get(edge.from);
            const to = this.boxes.get(edge.to);
            if (!from || !to) continue;
            live.add(edge.id);
            const style = edgeStyle(edge);
            const line = this.lines.get(edge.id);
            if (line && isAnchor(line.from) && line.from.shape === from && isAnchor(line.to) && line.to.shape === to) {
                line.update(style);
                continue;
            }
            if (line) this.scene.remove(line);
            const shape = new LineShape<TGraphShapeData>({
                id: `edge:${edge.id}`,
                from: { shape: from },
                to: { shape: to },
                arrow: 'end',
                selectable: false,
                interactive: false,
                ...style,
            });
            this.lines.set(edge.id, this.scene.add(shape, 'edges'));
        }
        for (const [id, line] of this.lines) {
            if (!live.has(id)) {
                this.scene.remove(line);
                this.lines.delete(id);
            }
        }
    }

    // two-way links: shift both arrows sideways so they do not overlap
    private applyOffsets(): void {
        for (const line of this.lines.values()) {
            const data = line.data;
            if (data?.kind !== 'edge' || !isAnchor(line.from) || !isAnchor(line.to)) continue;
            const { from, to } = data.edge;
            let offset: { x: number; y: number } | undefined;
            if (this.lines.has(`${to}->${from}`)) {
                const a = line.from.shape.getCenter();
                const b = line.to.shape.getCenter();
                const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                offset = {
                    x: (-(b.y - a.y) / len) * TWO_WAY_OFFSET,
                    y: ((b.x - a.x) / len) * TWO_WAY_OFFSET,
                };
            }
            line.from = { shape: line.from.shape, offset };
            line.to = { shape: line.to.shape, offset };
            line.invalidate();
        }
    }

    private fitView = (): void => {
        const { scene, camera } = this;
        if (scene.isDestroyed) return;
        if (scene.size.width === 0) {
            requestAnimationFrame(this.fitView);
            return;
        }
        const b = [...this.boxes.values()].map((s) => s.getBounds());
        if (b.length === 0) return;
        const minX = Math.min(...b.map((r) => r.x));
        const minY = Math.min(...b.map((r) => r.y));
        const maxX = Math.max(...b.map((r) => r.x + r.width));
        const maxY = Math.max(...b.map((r) => r.y + r.height));
        camera.fitRect({ x: minX, y: minY, width: maxX - minX, height: maxY - minY }, scene.size, 40);
        if (camera.zoom > 1) camera.set({ zoom: 1, x: minX - 40, y: minY - 40 });
    };

    private handleSelect = ({ shape }: TSceneEvents['select']): void => {
        const id = shape && !isGhostId(shape.id) ? shape.id : null;
        if (id !== this.store.selectedId) this.store.select(id);
    };

    private handleChange = ({ shape, kind, final }: TSceneEvents['change']): void => {
        if (kind !== 'move' || !(shape instanceof RectShape)) return;
        this.applyOffsets();
        if (!final) {
            this.dragging = new Set([shape.id]);
            return;
        }
        this.dragging = new Set();
        this.store.setPosition(shape.id, { x: shape.x, y: shape.y });
    };

    private passageBoxes = (): ReadonlyMap<string, RectShape<TGraphShapeData>> =>
        new Map([...this.boxes].filter(([id]) => !isGhostId(id)));

    private handleGroupDrag = (passageIds: ReadonlySet<string>): void => {
        this.dragging = passageIds;
        this.applyOffsets();
    };

    private handleAction = ({ shape }: TSceneEvents['action']): void => {
        const data = this.dataOf(shape);
        if (data?.kind !== 'ghost' || !data.ghost.resolved) return;
        const chapterId = data.ghost.passageId.split('-')[0];
        if (chapterId) router.navigate({ page: 'chapter', chapterId });
    };
}
