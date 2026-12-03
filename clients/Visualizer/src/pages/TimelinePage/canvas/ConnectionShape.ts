import {
    applyStroke,
    drawArrowHead,
    geometry,
    Shape,
    type TPoint,
    type TRect,
    type TRenderContext,
    type TShapeProps,
} from '../../../canvas';
import { connectionRoute } from './connectionRoute';

const CORNER_RADIUS = 6;
const ARROW_SCREEN_LENGTH = 9;

type TConnectionShapeProps<TData> = TShapeProps<TData> & {
    from: Shape;
    to: Shape;
};

const shortenEnd = (prev: TPoint, end: TPoint, by: number): TPoint => {
    const length = geometry.distance(prev, end);
    if (length <= by) return prev;
    return geometry.lerp(end, prev, by / length);
};

const traceRounded = (ctx: CanvasRenderingContext2D, points: TPoint[]): void => {
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
        const radius = Math.min(
            CORNER_RADIUS,
            geometry.distance(points[i - 1], points[i]) / 2,
            geometry.distance(points[i], points[i + 1]) / 2
        );
        ctx.arcTo(points[i].x, points[i].y, points[i + 1].x, points[i + 1].y, radius);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
};

export class ConnectionShape<TData = unknown> extends Shape<TData> {
    readonly kind = 'connection';
    readonly from: Shape;
    readonly to: Shape;

    constructor(props: TConnectionShapeProps<TData>) {
        super(props);
        this.from = props.from;
        this.to = props.to;
    }

    getPoints(): TPoint[] {
        return connectionRoute(this.from.getBounds(), this.to.getBounds());
    }

    getBounds(): TRect {
        return geometry.boundsOf(this.getPoints());
    }

    hitTest(p: TPoint, tolerance: number): boolean {
        const points = this.getPoints();
        return points.slice(1).some((b, i) => geometry.distanceToSegment(p, points[i], b) <= tolerance);
    }

    tracePath(ctx: CanvasRenderingContext2D): void {
        traceRounded(ctx, this.getPoints());
    }

    canTranslate(): boolean {
        return false;
    }

    // anchored to both chapters, so it follows them instead of moving on its own
    translate(): void {}

    draw(ctx: CanvasRenderingContext2D, rc: TRenderContext): void {
        if (!this.stroke) return;
        const points = this.getPoints();
        if (points.length < 2) return;
        const arrowLength = ARROW_SCREEN_LENGTH / rc.zoom;
        const tip = points[points.length - 1];
        const prev = points[points.length - 2];
        ctx.save();
        ctx.globalAlpha *= this.opacity;
        applyStroke(ctx, this.stroke, rc.zoom);
        ctx.beginPath();
        // stop the shaft at the arrowhead base so a thick line does not poke through the tip
        traceRounded(ctx, [...points.slice(0, -1), shortenEnd(prev, tip, arrowLength * 0.8)]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = this.stroke.color;
        drawArrowHead(ctx, prev, tip, arrowLength);
        ctx.restore();
    }
}
