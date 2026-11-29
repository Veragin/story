import { Time, type TimeManager } from '@story/shared';
import { RectShape, type Camera, type Shape, type TPoint, type TSceneEvents } from '../../../canvas';
import { displayText } from '../../../domain/passageText';
import type { TimelineStore } from '../TimelineStore';
import { shapeRange, snapX, timelineDataOf, type TTimelineShapeData } from './timelineShapes';
import { TriggerShape } from './TriggerShape';

export type TTimelineTooltip = { title: string; lines: string[]; x: number; y: number } | null;

// `undefined` leaves the current tooltip as it is
type TTooltipUpdate = TTimelineTooltip | undefined;

const renderTime = (timeManager: TimeManager, seconds: number): string =>
    timeManager.renderTime(Time.fromS(Math.max(0, seconds)), 'dateTime');

const withDescription = (description: string): string[] => (description ? [description] : []);

export const hoverTooltip = (
    store: TimelineStore,
    timeManager: TimeManager,
    shape: Shape | null,
    screen: TPoint
): TTooltipUpdate => {
    const data = timelineDataOf(shape);
    if (!data) return null;
    const pos = { x: screen.x + 14, y: screen.y + 14 };
    if (data.kind === 'chapter') {
        const dto = store.chapters.get(data.id);
        const range = store.chapterRange(data.id);
        if (!dto || !range) return undefined;
        return {
            title: store.chapterTitle(data.id),
            lines: [
                `${renderTime(timeManager, range.start)} – ${renderTime(timeManager, range.end)}`,
                ...withDescription(displayText(dto.description, '')),
            ],
            ...pos,
        };
    }
    const dto = store.triggers.get(data.id);
    const time = store.triggerTime(data.id);
    if (!dto || time === null) return undefined;
    return {
        title: displayText(dto.name, data.id),
        lines: [renderTime(timeManager, time), ...withDescription(displayText(dto.description, ''))],
        ...pos,
    };
};

export const dragTooltip = (
    store: TimelineStore,
    timeManager: TimeManager,
    camera: Camera,
    shape: Shape,
    data: TTimelineShapeData,
    { kind, edge }: Pick<TSceneEvents['change'], 'kind' | 'edge'>
): TTooltipUpdate => {
    const b = shape.getBounds();
    const screen = camera.worldToScreen({ x: b.x, y: b.y + b.height });
    const pos = { x: Math.max(0, screen.x), y: screen.y + 8 };
    if (data.kind === 'trigger' && shape instanceof TriggerShape) {
        const title = renderTime(timeManager, snapX(store.uiState, shape.x));
        return { title, lines: [], ...pos, y: screen.y - 60 };
    }
    const range = store.chapterRange(data.id);
    if (!range || !(shape instanceof RectShape)) return undefined;
    const { start, end } = shapeRange(store.uiState, shape, kind, edge, range);
    return { title: `${renderTime(timeManager, start)} – ${renderTime(timeManager, end)}`, lines: [], ...pos };
};
