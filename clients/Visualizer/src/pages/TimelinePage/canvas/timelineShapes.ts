import type { TMaybeCode } from '@story/protocol';
import {
    LineShape,
    RectShape,
    type Scene,
    type SelectionController,
    type Shape,
    type TDragAxis,
    type TSceneEvents,
    type TScenePointerEvent,
} from '../../../canvas';
import { displayText } from '../../../domain/passageText';
import { hashColor, type THashHsl } from '../../../utils/hashColor';
import type { TimelineStore } from '../TimelineStore';
import type { TimelineUiState } from '../TimelineUiState';
import { CHAPTER_HEIGHT, TRIGGER_DOT_OFFSET, type TTimelineSelection, type TTimeRange } from '../timelineTypes';
import { snapStep, snapTime } from './timeScale';
import type { TimeStripShape } from './TimeStripShape';
import { TriggerShape } from './TriggerShape';

export type TTimelineShapeData = { kind: 'chapter' | 'trigger'; id: string };

export type TChapterModel = {
    id: string;
    x: number;
    width: number;
    y: number;
    label: string;
    fill: string;
    visible: boolean;
};

export type TTriggerModel = { id: string; x: number; name: string; visible: boolean };

const MIN_CHAPTER_WIDTH = 6;

const LOCATION_HSL: THashHsl = { saturation: 40, lightness: 34 };

const locationColor = (location: TMaybeCode<string>) =>
    hashColor(typeof location === 'string' ? location : location.code, LOCATION_HSL);

export const timelineDataOf = (shape: Shape | null | undefined): TTimelineShapeData | null => {
    const data: unknown = shape?.data;
    if (typeof data !== 'object' || data === null || !('kind' in data) || !('id' in data)) return null;
    const { kind, id } = data;
    return (kind === 'chapter' || kind === 'trigger') && typeof id === 'string' ? { kind, id } : null;
};

export const chapterModels = (store: TimelineStore): TChapterModel[] =>
    store.chapterIds.flatMap((id) => {
        const range = store.chapterRange(id);
        const dto = store.chapters.get(id);
        if (!range || !dto) return [];
        const x = store.uiState.timeToX(range.start);
        return [
            {
                id,
                x,
                width: Math.max(MIN_CHAPTER_WIDTH, store.uiState.timeToX(range.end) - x),
                y: store.chapterY(id),
                label: store.chapterTitle(id),
                fill: locationColor(dto.location),
                visible: store.isChapterVisible(id),
            },
        ];
    });

export const triggerModels = (store: TimelineStore): TTriggerModel[] =>
    [...store.triggers.values()].flatMap((t) => {
        const time = store.triggerTime(t.triggerId);
        if (time === null) return [];
        return [
            {
                id: t.triggerId,
                x: store.uiState.timeToX(time),
                name: displayText(t.name, t.triggerId),
                visible:
                    store.uiState.showTriggers &&
                    (!store.chapters.has(t.chapterId) || store.isChapterVisible(t.chapterId)),
            },
        ];
    });

export const snapX = (uiState: TimelineUiState, x: number): number =>
    Math.max(0, snapTime(uiState.xToTime(x), uiState.pps));

export const shapeRange = (
    uiState: TimelineUiState,
    shape: RectShape,
    kind: TSceneEvents['change']['kind'],
    edge: TSceneEvents['change']['edge'],
    range: TTimeRange
): TTimeRange => {
    const pps = uiState.pps;
    if (kind === 'move') {
        if (shape.x === uiState.timeToX(range.start)) return range; // snapping would shift an off-grid start
        const start = snapX(uiState, shape.x);
        return { start, end: start + (range.end - range.start) };
    }
    let { start, end } = range;
    if (edge === 'left') start = Math.min(snapX(uiState, shape.x), end - snapStep(pps));
    if (edge === 'right') end = Math.max(snapX(uiState, shape.x + shape.width), start + snapStep(pps));
    return { start: Math.max(0, start), end };
};

type TTimelineShapesOptions = {
    scene: Scene;
    strip: TimeStripShape;
    chapterDragAxis: (e: TScenePointerEvent) => TDragAxis | null;
    onOpenChapter: (chapterId: string) => void;
    onOpenTrigger?: (triggerId: string) => void;
};

export class TimelineShapes {
    private chapterShapes = new Map<string, RectShape<TTimelineShapeData>>();
    private triggerShapes = new Map<string, TriggerShape<TTimelineShapeData>>();
    private lines: LineShape[] = [];

    constructor(private readonly opts: TTimelineShapesOptions) {}

    shapeOf(kind: 'chapter' | 'trigger', id: string): Shape | undefined {
        return kind === 'chapter' ? this.chapterShapes.get(id) : this.triggerShapes.get(id);
    }

    applyChapters(models: TChapterModel[]): void {
        const { scene } = this.opts;
        const seen = new Set<string>();
        for (const m of models) {
            seen.add(m.id);
            const existing = this.chapterShapes.get(m.id);
            const props = { x: m.x, y: m.y, width: m.width, label: m.label, fill: m.fill, visible: m.visible };
            if (existing) {
                existing.update(props);
                continue;
            }
            const shape = new RectShape<TTimelineShapeData>({
                ...props,
                id: `chapter:${m.id}`,
                height: CHAPTER_HEIGHT,
                cornerRadius: 6,
                stroke: { color: '#ffffff55', width: 1, screenWidth: true },
                hoverStyle: { stroke: { color: '#ffffff', width: 2, screenWidth: true } },
                draggable: true,
                drag: { resolveAxis: this.opts.chapterDragAxis },
                resizeEdges: ['left', 'right'],
                minWidth: MIN_CHAPTER_WIDTH,
                labelStyle: { color: '#fff', fontSize: 14 },
                data: { kind: 'chapter', id: m.id },
                onAction: () => this.opts.onOpenChapter(m.id),
            });
            this.chapterShapes.set(m.id, scene.add(shape, 'chapters'));
        }
        for (const [id, shape] of this.chapterShapes) {
            if (seen.has(id)) continue;
            scene.remove(shape);
            this.chapterShapes.delete(id);
        }
    }

    applyTriggers(models: TTriggerModel[]): void {
        const { scene, strip } = this.opts;
        const seen = new Set<string>();
        for (const m of models) {
            seen.add(m.id);
            const existing = this.triggerShapes.get(m.id);
            if (existing) {
                existing.update({ x: m.x, name: m.name, visible: m.visible });
                continue;
            }
            const shape = new TriggerShape<TTimelineShapeData>({
                id: `trigger:${m.id}`,
                x: m.x,
                name: m.name,
                visible: m.visible,
                getY: () => strip.top + TRIGGER_DOT_OFFSET,
                draggable: true,
                drag: { axis: 'x' },
                cursor: 'pointer',
                hoverStyle: { fill: '#66bb6a' },
                data: { kind: 'trigger', id: m.id },
                onAction: () => this.opts.onOpenTrigger?.(m.id),
            });
            this.triggerShapes.set(m.id, scene.add(shape, 'triggers'));
        }
        for (const [id, shape] of this.triggerShapes) {
            if (seen.has(id)) continue;
            scene.remove(shape);
            this.triggerShapes.delete(id);
        }
    }

    applyConnections(connections: { from: string; to: string }[], show: boolean): void {
        const { scene } = this.opts;
        for (const line of this.lines) scene.remove(line);
        this.lines = [];
        for (const { from, to } of connections) {
            const a = this.chapterShapes.get(from);
            const b = this.chapterShapes.get(to);
            if (!a || !b) continue;
            const line = new LineShape({
                from: { shape: a },
                to: { shape: b },
                arrow: 'end',
                stroke: { color: '#ff8a65', width: 2, screenWidth: true },
                interactive: false,
                selectable: false,
                visible: show && a.visible && b.visible,
            });
            this.lines.push(scene.add(line, 'connections'));
        }
    }

    applySelection(selection: SelectionController, selected: TTimelineSelection): void {
        const shape = selected ? this.shapeOf(selected.kind, selected.id) : undefined;
        const target = shape && shape.visible ? shape : null;
        if (selection.selected !== target) selection.select(target);
    }
}
