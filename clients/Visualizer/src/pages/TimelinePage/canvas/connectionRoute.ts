import type { TPoint, TRect } from '../../../canvas';

export const CONNECTION_GAP = 16;

const bottomOf = (r: TRect) => r.y + r.height;
const middleOf = (r: TRect) => r.y + r.height / 2;

const laneBetween = (from: TRect, to: TRect): number => {
    if (to.y >= bottomOf(from)) return (bottomOf(from) + to.y) / 2;
    if (bottomOf(to) <= from.y) return (bottomOf(to) + from.y) / 2;
    return Math.max(bottomOf(from), bottomOf(to)) + CONNECTION_GAP;
};

const isRedundant = (prev: TPoint, cur: TPoint, next: TPoint) =>
    (prev.x === cur.x && cur.x === next.x) || (prev.y === cur.y && cur.y === next.y);

const simplify = (points: TPoint[]): TPoint[] =>
    points.filter((p, i) => {
        if (i === 0 || i === points.length - 1) return true;
        return !isRedundant(points[i - 1], p, points[i + 1]);
    });

export const connectionRoute = (from: TRect, to: TRect): TPoint[] => {
    const start = { x: from.x + from.width, y: middleOf(from) };
    const end = { x: to.x, y: middleOf(to) };
    const trunkX = start.x + CONNECTION_GAP;

    if (end.x - trunkX >= CONNECTION_GAP) {
        return simplify([start, { x: trunkX, y: start.y }, { x: trunkX, y: end.y }, end]);
    }

    const laneY = laneBetween(from, to);
    const entryX = end.x - CONNECTION_GAP;
    return simplify([
        start,
        { x: trunkX, y: start.y },
        { x: trunkX, y: laneY },
        { x: entryX, y: laneY },
        { x: entryX, y: end.y },
        end,
    ]);
};
