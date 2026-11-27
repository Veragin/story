import { autorun, runInAction } from 'mobx';
import type { TimeManager } from '@story/shared';
import { Camera, RectShape, Scene, SelectionController, type TSceneEvents } from '../../../canvas';
import type { TimelineStore } from '../TimelineStore';
import { attachStripPan, timelineAxisZoom, trackAxisKeys } from './timelineInput';
import { chapterModels, shapeRange, snapX, timelineDataOf, TimelineShapes, triggerModels } from './timelineShapes';
import { dragTooltip, hoverTooltip, type TTimelineTooltip } from './timelineTooltips';
import { TimeStripShape } from './TimeStripShape';
import { TriggerShape } from './TriggerShape';

type TTimelineViewOptions = {
    timeManager: TimeManager;
    onTooltip?: (tooltip: TTimelineTooltip) => void;
    onOpenTrigger?: (triggerId: string) => void;
};

export class TimelineView {
    readonly camera: Camera;
    readonly scene: Scene;
    readonly selection: SelectionController;
    readonly strip: TimeStripShape;

    private readonly shapes: TimelineShapes;
    private dragging = false;
    private placed: boolean;
    private disposers: (() => void)[] = [];

    constructor(
        readonly canvas: HTMLCanvasElement,
        readonly store: TimelineStore,
        private readonly opts: TTimelineViewOptions
    ) {
        const saved = store.uiState.savedCamera;
        this.placed = saved !== null;
        this.camera = new Camera({ x: saved?.x ?? 0, y: saved?.y ?? -40, zoom: 1, minZoom: 1, maxZoom: 1 });
        this.scene = new Scene(canvas, {
            camera: this.camera,
            background: '#000',
            axisZoom: timelineAxisZoom(store.uiState, this.camera),
        });
        this.selection = new SelectionController(this.scene);
        this.scene.layer('connections', 0);
        this.scene.layer('chapters', 1);
        this.scene.layer('strip', 10);
        this.scene.layer('triggers', 11);

        this.strip = this.scene.add(
            new TimeStripShape({
                getViewport: () => this.scene.size,
                getPps: () => this.store.uiState.pps,
                timeManager: opts.timeManager,
            }),
            'strip'
        );

        const axisKeys = trackAxisKeys();
        this.shapes = new TimelineShapes({
            scene: this.scene,
            strip: this.strip,
            chapterDragAxis: axisKeys.chapterDragAxis,
            onOpenChapter: (chapterId) => this.store.openChapter(chapterId),
            onOpenTrigger: (triggerId) => this.opts.onOpenTrigger?.(triggerId),
        });

        this.disposers.push(
            axisKeys.dispose,
            attachStripPan(this.scene, this.strip),
            this.scene.addDrawHook(this.drawGrid, 'before'),
            this.store.uiState.persistCamera(this.camera),
            this.scene.events.on('select', this.handleSelect),
            this.scene.events.on('change', this.handleChange),
            this.scene.events.on('pointermove', ({ shape, screen }) => {
                if (!this.opts.onTooltip) return;
                const tooltip = hoverTooltip(this.store, this.opts.timeManager, shape, screen);
                if (tooltip !== undefined) this.opts.onTooltip(tooltip);
            }),
            this.scene.events.on('hover', ({ shape }) => {
                if (!shape) this.opts.onTooltip?.(null);
            }),
            autorun(() => this.sync())
        );
    }

    destroy(): void {
        for (const d of this.disposers.splice(0)) d();
        this.selection.destroy();
        this.scene.destroy();
    }

    viewCenterTime(): number {
        return Math.max(0, this.store.uiState.xToTime(this.camera.x + this.scene.size.width / 2));
    }

    shapeOf(kind: 'chapter' | 'trigger', id: string) {
        return this.shapes.shapeOf(kind, id);
    }

    private drawGrid = (ctx: CanvasRenderingContext2D): void => {
        const top = this.camera.y;
        const bottom = this.strip.top;
        ctx.save();
        ctx.strokeStyle = '#ffffff12';
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        for (const tick of this.strip.ticks()) {
            const x = this.store.uiState.timeToX(tick.seconds);
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, bottom);
            ctx.stroke();
        }
        ctx.restore();
    };

    // reads every observable before the dragging bail-out, so the autorun keeps its deps
    private sync(): void {
        const store = this.store;
        const chapters = chapterModels(store);
        const triggers = triggerModels(store);
        const connections = store.connections;
        const showConnections = store.uiState.showConnections;
        const selected = store.uiState.selected;
        void store.revision;

        if (this.dragging) return; // the gesture's end commits, which re-runs this

        // selecting writes back to the store (`handleSelect`)
        runInAction(() => {
            this.shapes.applyChapters(chapters);
            this.shapes.applyTriggers(triggers);
            this.shapes.applyConnections(connections, showConnections);
            this.shapes.applySelection(this.selection, selected);
        });

        if (!this.placed && chapters.length > 0) {
            this.placed = true;
            const first = Math.min(...chapters.map((c) => c.x));
            const top = Math.min(...chapters.map((c) => c.y));
            this.camera.set({ x: first - 80, y: top - 40 });
        }
    }

    private handleSelect = ({ shape }: TSceneEvents['select']): void => {
        const next = timelineDataOf(shape);
        const cur = this.store.uiState.selected;
        if (cur?.kind === next?.kind && cur?.id === next?.id) return;
        this.store.uiState.select(next ? { kind: next.kind, id: next.id } : null);
    };

    private handleChange = ({ shape, kind, final, edge }: TSceneEvents['change']): void => {
        const data = timelineDataOf(shape);
        if (!data) return;
        if (!final) {
            this.dragging = true;
            if (!this.opts.onTooltip) return;
            const tooltip = dragTooltip(this.store, this.opts.timeManager, this.camera, shape, data, { kind, edge });
            if (tooltip !== undefined) this.opts.onTooltip(tooltip);
            return;
        }
        this.dragging = false;
        this.opts.onTooltip?.(null);
        const uiState = this.store.uiState;
        if (data.kind === 'trigger' && shape instanceof TriggerShape) {
            void this.store.edits.commitTrigger(data.id, snapX(uiState, shape.x));
            return;
        }
        if (data.kind !== 'chapter' || !(shape instanceof RectShape)) return;
        const range = this.store.chapterRange(data.id);
        if (!range) return;
        const { start, end } = shapeRange(uiState, shape, kind, edge, range);
        void this.store.edits.commitChapter(data.id, { start, end, y: shape.y });
    };
}
