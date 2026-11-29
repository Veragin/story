import type { Camera, TSize } from '../../../canvas';
import {
    DESCRIPTION_FONT_SIZE,
    DESCRIPTION_MIN_ZOOM,
    EMPTY_TILE_FILL,
    EMPTY_TILE_STROKE,
    HEX_POINTS,
    HEX_RADIUS,
    LABEL_FONT_SIZE,
    LABEL_MIN_ZOOM,
    MAP_TILE_AVG_HEIGHT,
    MAP_TILE_WIDTH,
    WIDGET_BORDER_COLOR,
    WIDGET_BORDER_WIDTH,
} from './tileConstants';
import { computeTilePos, findNeighbor, mapWorldBounds, minimapSize } from './tileGeometry';
import { descriptionLines, ellipsize, textColorFor, TILE_FONT_FAMILY } from './tileText';
import type { TMapDocument, TTile, TTileTool } from './types';

type TTileRange = { startI: number; endI: number; startJ: number; endJ: number };

export type TTileHighlight = {
    hover: TTile | null;
    selected: TTile | null;
    tool: TTileTool;
    brushSize: number;
};

export const drawTileGrid = (ctx: CanvasRenderingContext2D, map: TMapDocument, camera: Camera, size: TSize) => {
    const range = visibleRange(map, camera, size);
    ctx.lineWidth = 3;
    for (let i = range.startI; i <= range.endI; i++) {
        for (let j = range.startJ; j <= range.endJ; j++) {
            drawTile(ctx, map, i, j);
        }
    }
    drawTexts(ctx, map, range, camera.zoom);
};

export const drawTileHighlights = (
    ctx: CanvasRenderingContext2D,
    map: TMapDocument,
    { hover, selected, tool, brushSize }: TTileHighlight,
    zoom: number
) => {
    ctx.lineWidth = 2 / Math.max(zoom, 0.5);
    if (hover) {
        ctx.strokeStyle = '#FF0000';
        const tiles = tool === 'paint' ? findNeighbor(hover.i, hover.j, brushSize, map.height, map.width) : [hover];
        for (const t of tiles) {
            prepareTilePath(ctx, t.i, t.j);
            ctx.stroke();
        }
    }
    if (selected && tool === 'select') {
        ctx.strokeStyle = '#FFDE04';
        ctx.lineWidth = 4 / Math.max(zoom, 0.5);
        prepareTilePath(ctx, selected.i, selected.j);
        ctx.stroke();
    }
};

export const drawMinimap = (ctx: CanvasRenderingContext2D, map: TMapDocument, camera: Camera, viewSize: TSize) => {
    const size = minimapSize(viewSize, map);
    const top = viewSize.height - size.height;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, top, size.width, size.height);

    const cellW = size.width / map.width;
    const cellH = size.height / map.height;
    for (let i = 0; i < map.height; i++) {
        for (let j = 0; j < map.width; j++) {
            const tile = map.data[i]?.[j]?.tile;
            if (tile === undefined || tile === 'none') continue;
            ctx.fillStyle = map.palette[tile]?.color ?? '#000000';
            ctx.fillRect(j * cellW, top + i * cellH, cellW + 1, cellH + 1);
        }
    }

    const bounds = mapWorldBounds(map);
    const view = camera.visibleRect(viewSize);
    ctx.save();
    ctx.strokeStyle = '#FFDE04';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(0, top, size.width, size.height);
    ctx.clip();
    ctx.beginPath();
    ctx.rect(
        ((view.x - bounds.x) / bounds.width) * size.width,
        top + ((view.y - bounds.y) / bounds.height) * size.height,
        (view.width / bounds.width) * size.width,
        (view.height / bounds.height) * size.height
    );
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.lineWidth = WIDGET_BORDER_WIDTH;
    ctx.strokeStyle = WIDGET_BORDER_COLOR;
    ctx.roundRect?.(1, top, size.width, size.height - 1, 6);
    ctx.stroke();
};

const visibleRange = (map: Pick<TMapDocument, 'width' | 'height'>, camera: Camera, size: TSize): TTileRange => {
    const view = camera.visibleRect(size);
    const clampI = (v: number) => Math.min(Math.max(0, v), map.height - 1);
    const clampJ = (v: number) => Math.min(Math.max(0, v), map.width - 1);
    return {
        startI: clampI(Math.floor((view.y - HEX_RADIUS) / MAP_TILE_AVG_HEIGHT)),
        endI: clampI(Math.ceil((view.y + view.height + HEX_RADIUS) / MAP_TILE_AVG_HEIGHT)),
        startJ: clampJ(Math.floor(view.x / MAP_TILE_WIDTH) - 1),
        endJ: clampJ(Math.ceil((view.x + view.width) / MAP_TILE_WIDTH)),
    };
};

const drawTile = (ctx: CanvasRenderingContext2D, map: TMapDocument, i: number, j: number) => {
    const tile = map.data[i]?.[j]?.tile;
    if (tile === undefined) return;
    const color = tile === 'none' ? undefined : map.palette[tile]?.color;
    prepareTilePath(ctx, i, j);
    if (color) {
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
    } else {
        ctx.fillStyle = EMPTY_TILE_FILL;
        ctx.strokeStyle = EMPTY_TILE_STROKE;
        ctx.lineWidth = 1;
    }
    ctx.fill();
    ctx.stroke();
};

const drawTexts = (ctx: CanvasRenderingContext2D, map: TMapDocument, range: TTileRange, zoom: number) => {
    if (zoom < LABEL_MIN_ZOOM) return;
    const withDescription = zoom >= DESCRIPTION_MIN_ZOOM;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = range.startI; i <= range.endI; i++) {
        for (let j = range.startJ; j <= range.endJ; j++) {
            const tile = map.data[i]?.[j];
            if (!tile || (!tile.label && !tile.description)) continue;
            const { x, y } = computeTilePos(i, j);
            ctx.fillStyle = textColorFor(tile.tile === 'none' ? undefined : map.palette[tile.tile]?.color);
            const lines = withDescription && tile.description ? descriptionLines(tile.description) : [];
            const labelHeight = tile.label ? LABEL_FONT_SIZE * 1.2 : 0;
            const total = labelHeight + lines.length * DESCRIPTION_FONT_SIZE * 1.2;
            let top = y - total / 2;
            if (tile.label) {
                ctx.font = `bold ${LABEL_FONT_SIZE}px ${TILE_FONT_FAMILY}`;
                ctx.fillText(ellipsize(tile.label, LABEL_FONT_SIZE, 'bold'), x, top + labelHeight / 2);
                top += labelHeight;
            }
            if (lines.length > 0) {
                ctx.font = `${DESCRIPTION_FONT_SIZE}px ${TILE_FONT_FAMILY}`;
                lines.forEach((line, k) => ctx.fillText(line, x, top + DESCRIPTION_FONT_SIZE * 1.2 * (k + 0.5)));
            } else if (tile.description) {
                // too small to read at this zoom: marker only
                ctx.beginPath();
                ctx.arc(x, y + HEX_RADIUS * 0.55, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
};

const prepareTilePath = (ctx: CanvasRenderingContext2D, i: number, j: number) => {
    const { x, y } = computeTilePos(i, j);
    ctx.beginPath();
    ctx.moveTo(x + HEX_POINTS[0].x, y + HEX_POINTS[0].y);
    for (let k = 1; k < HEX_POINTS.length; k++) {
        ctx.lineTo(x + HEX_POINTS[k].x, y + HEX_POINTS[k].y);
    }
    ctx.closePath();
};
