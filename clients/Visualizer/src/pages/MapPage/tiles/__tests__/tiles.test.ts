import '@story/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Camera, Scene } from '../../../../canvas';
import {
    createCanvas,
    drag,
    fire,
    flushFrames,
    hover,
    installFrames,
    pendingFrames,
    uninstallFrames,
} from '../../../../canvas/__tests__/helpers';
import { createDefaultMapData } from '../createDefaultMapData';
import { MapStore, type IMapHost } from '../MapStore';
import { computeTileIndex, computeTilePos, findNeighbor, mapWorldBounds, minimapSize } from '../tileGeometry';
import { descriptionLines, textColorFor } from '../tileText';
import { HEX_POINTS } from '../tileConstants';
import { TilesLayer } from '../TilesLayer';
import type { TMapDocument } from '../types';

type TCalls = { name: string; args: unknown[] }[];
const callsOf = (canvas: HTMLCanvasElement) => (canvas.getContext('2d') as unknown as { __calls: TCalls }).__calls;

const makeHost = (map: TMapDocument, camera = new Camera()) => {
    const host: IMapHost & { edits: number } = {
        map,
        camera,
        edits: 0,
        onMapEdited() {
            host.edits++;
        },
    };
    return host;
};

beforeEach(() => {
    installFrames();
    sessionStorage.clear();
});
afterEach(() => {
    uninstallFrames();
    document.body.innerHTML = '';
});

describe('createDefaultMapData', () => {
    it('builds `height` rows of `width` tiles (it used to be transposed)', () => {
        const map = createDefaultMapData('global', 'World', 7, 3);
        expect(map.data).toHaveLength(3);
        expect(map.data.every((row) => row.length === 7)).toBe(true);
        expect(map.locations).toEqual({});
        expect(map.palette.none).toBeDefined();
    });
});

describe('hex geometry', () => {
    it('finds the tile under a point, including near the pointed hex corners', () => {
        for (const [i, j] of [
            [0, 0],
            [1, 0],
            [3, 5],
            [4, 2],
        ]) {
            const c = computeTilePos(i, j);
            expect(computeTileIndex(c.x, c.y)).toEqual({ i, j });
            // just inside the top and bottom corners of the hexagon
            expect(computeTileIndex(c.x + HEX_POINTS[0].x, c.y + HEX_POINTS[0].y - 2)).toEqual({ i, j });
            expect(computeTileIndex(c.x + HEX_POINTS[3].x, c.y + HEX_POINTS[3].y + 2)).toEqual({ i, j });
        }
    });

    it('clips the brush to the map: rows against height, columns against width', () => {
        const tiles = findNeighbor(0, 9, 2, 3, 10);
        expect(tiles.every((t) => t.i >= 0 && t.i < 3 && t.j >= 0 && t.j < 10)).toBe(true);
        expect(tiles).toContainEqual({ i: 0, j: 9 });
    });

    it('computes the map bounds from columns (width) and rows (height)', () => {
        const wide = mapWorldBounds({ width: 20, height: 2 });
        expect(wide.width).toBeGreaterThan(wide.height);
    });
});

describe('MapStore editing', () => {
    it('paints the brush, sets tile texts and palette colours, and reports each edit to the host', () => {
        const map = createDefaultMapData('global', 'World', 10, 10);
        const host = makeHost(map);
        const store = new MapStore(host);
        store.setBrushSize(1);
        store.setSelectedColorId('water');
        expect(store.paint({ i: 2, j: 2 })).toBe(true);
        expect(map.data[2][2].tile).toBe('water');
        expect(store.paint({ i: 2, j: 2 })).toBe(false);

        store.setTileText({ i: 2, j: 2 }, { label: 'Lake', description: 'Cold' });
        expect(map.data[2][2]).toEqual({ tile: 'water', label: 'Lake', description: 'Cold' });
        store.setTileText({ i: 2, j: 2 }, { description: '' });
        expect(map.data[2][2]).toEqual({ tile: 'water', label: 'Lake' });

        store.setPaletteColor('ice', { name: 'Ice', color: '#ddeeff' });
        expect(store.selectedColorId).toBe('ice');
        store.deleteColor();
        expect(map.palette.ice).toBeUndefined();
        expect(host.edits).toBe(5);
    });

    it('deleting a colour turns its tiles into none', () => {
        const map = createDefaultMapData('global', 'World', 4, 4);
        map.data[1][1].tile = 'grass';
        const store = new MapStore(makeHost(map));
        store.setSelectedColorId('grass');
        store.deleteColor();
        expect(map.data[1][1].tile).toBe('none');
    });
});

describe('tiles layer', () => {
    const attach = (zoom = 1) => {
        const map = createDefaultMapData('global', 'World', 12, 8);
        map.data[1][1] = { tile: 'grass', label: 'Meadow', description: 'Flowers everywhere' };
        const camera = new Camera({ x: 0, y: -40, zoom });
        const host = makeHost(map, camera);
        const store = new MapStore(host);
        const canvas = createCanvas(800, 600);
        const scene = new Scene(canvas, { camera, background: '#000' });
        const layer = new TilesLayer(scene, store);
        const detach = () => {
            layer.destroy();
            scene.destroy();
        };
        return { map, camera, host, store, canvas, scene, layer, detach };
    };
    const screenOf = (camera: Camera, i: number, j: number) => camera.worldToScreen(computeTilePos(i, j));
    const wheel = (canvas: HTMLCanvasElement, init: WheelEventInit) => {
        const e = new WheelEvent('wheel', { clientX: 100, clientY: 100, cancelable: true, ...init });
        canvas.dispatchEvent(e);
        return e;
    };

    it('registers on the scene and removes its hooks and interactions on destroy', () => {
        const { scene, layer } = attach();
        expect(scene.input.interactions).toHaveLength(2);
        layer.destroy();
        expect(scene.input.interactions).toHaveLength(0);
        scene.destroy();
    });

    it('redraws on demand only: camera moves and store changes, not after destroy', () => {
        const { camera, store, detach } = attach();
        flushFrames(3);
        expect(pendingFrames()).toBe(0); // no endless loop
        camera.set({ x: 10 });
        expect(pendingFrames()).toBe(1);
        flushFrames();
        store.setBrushSize(4);
        expect(pendingFrames()).toBe(1);
        flushFrames();
        store.setInteractive(true);
        store.setHoverTile({ i: 2, j: 2 });
        expect(pendingFrames()).toBe(1);
        detach();
        expect(pendingFrames()).toBe(0);
        camera.set({ x: 20 });
        expect(pendingFrames()).toBe(0);
    });

    it('draws tile labels when zoomed in, and descriptions only when zoomed in further', () => {
        const texts = (zoom: number) => {
            const { canvas, detach } = attach(zoom);
            callsOf(canvas).length = 0;
            flushFrames();
            const out = callsOf(canvas)
                .filter((c) => c.name === 'fillText')
                .map((c) => c.args[0]);
            detach();
            return out;
        };
        expect(texts(0.4)).toEqual([]);
        expect(texts(1)).toEqual(['Meadow']);
        const zoomedIn = texts(2);
        expect(zoomedIn[0]).toBe('Meadow');
        expect(zoomedIn.slice(1).join(' ')).toBe('Flowers everywhere');
    });

    it('ignores the pointer unless interactive; then paints, selects and zooms', () => {
        const { canvas, store, map, camera } = attach();
        store.setBrushSize(1);
        store.setSelectedColorId('water');
        const screen = screenOf(camera, 3, 4);

        fire(canvas, 'pointerdown', screen.x, screen.y);
        fire(canvas, 'pointerup', screen.x, screen.y);
        expect(map.data[3][4].tile).toBe('none');

        store.setInteractive(true);
        fire(canvas, 'pointerdown', screen.x, screen.y);
        fire(canvas, 'pointerup', screen.x, screen.y);
        expect(map.data[3][4].tile).toBe('water');

        store.setTool('select');
        fire(canvas, 'pointerdown', screen.x, screen.y);
        fire(canvas, 'pointerup', screen.x, screen.y);
        expect(store.selectedTile).toEqual({ i: 3, j: 4 });

        wheel(canvas, { deltaY: -100 });
        expect(camera.zoom).toBeGreaterThan(1);
        const zoom = camera.zoom;
        wheel(canvas, { deltaY: -100, shiftKey: true });
        expect(camera.zoom).toBe(zoom);
        expect(store.brushSize).toBe(2);
        wheel(canvas, { deltaY: 0, deltaX: 100, shiftKey: true });
        expect(store.brushSize).toBe(1);
    });

    it('left-drag paints every tile under the stroke instead of panning', () => {
        const { canvas, store, map, camera } = attach();
        store.setInteractive(true);
        store.setBrushSize(1);
        store.setSelectedColorId('water');
        const from = screenOf(camera, 2, 1);
        const to = screenOf(camera, 2, 6);
        drag(canvas, [from.x, from.y], [to.x, to.y], 20);
        expect(camera.state).toEqual({ x: 0, y: -40, zoom: 1 });
        expect(map.data[2].map((t) => t.tile)).toEqual([
            'none',
            'water',
            'water',
            'water',
            'water',
            'water',
            'water',
            'none',
            'none',
            'none',
            'none',
            'none',
        ]);
        expect(store.hoverTile).toEqual({ i: 2, j: 6 });
    });

    it('paints the whole brush and selects on release where the pointer ends', () => {
        const { canvas, store, map, camera } = attach();
        store.setInteractive(true);
        store.setBrushSize(2);
        store.setSelectedColorId('water');
        const at = screenOf(camera, 3, 4);
        fire(canvas, 'pointerdown', at.x, at.y);
        fire(canvas, 'pointerup', at.x, at.y);
        const painted = map.data.flatMap((row, i) => row.flatMap((t, j) => (t.tile === 'water' ? [{ i, j }] : [])));
        expect(painted).toEqual(expect.arrayContaining(findNeighbor(3, 4, 2, map.height, map.width)));
        expect(painted).toHaveLength(findNeighbor(3, 4, 2, map.height, map.width).length);

        store.setTool('select');
        const end = screenOf(camera, 5, 5);
        drag(canvas, [at.x, at.y], [end.x, end.y]);
        expect(store.selectedTile).toEqual({ i: 5, j: 5 });
        expect(camera.state).toEqual({ x: 0, y: -40, zoom: 1 });
    });

    it('right- and middle-drag pan the shared camera at once, without a click threshold', () => {
        const { canvas, store, camera } = attach();
        store.setInteractive(true);
        fire(canvas, 'pointerdown', 300, 300, { button: 2 });
        fire(canvas, 'pointermove', 250, 280, { button: 2 });
        fire(canvas, 'pointerup', 250, 280, { button: 2 });
        expect(camera.x).toBe(50);
        expect(camera.y).toBe(-20);
        fire(canvas, 'pointerdown', 300, 300, { button: 1 });
        fire(canvas, 'pointermove', 298, 299, { button: 1 });
        fire(canvas, 'pointerup', 298, 299, { button: 1 });
        expect(camera.x).toBe(52);
        expect(camera.y).toBe(-19);
    });

    it('hovers the tile under the pointer, none on the minimap, and clears on leave', () => {
        const { canvas, store, camera } = attach();
        const at = screenOf(camera, 3, 4);
        hover(canvas, at.x, at.y);
        expect(store.hoverTile).toBeNull();
        store.setInteractive(true);
        hover(canvas, at.x, at.y);
        expect(store.hoverTile).toEqual({ i: 3, j: 4 });
        hover(canvas, 5, 595);
        expect(store.hoverTile).toBeNull();
        hover(canvas, at.x, at.y);
        fire(canvas, 'pointerleave', at.x, at.y);
        expect(store.hoverTile).toBeNull();
    });

    it('follows the camera under a still pointer: hover and paint keep up with keyboard panning', () => {
        const { canvas, store, map, camera } = attach();
        store.setInteractive(true);
        store.setBrushSize(1);
        store.setSelectedColorId('water');
        const at = screenOf(camera, 3, 4);
        hover(canvas, at.x, at.y);
        const next = computeTilePos(3, 5);
        const here = computeTilePos(3, 4);
        camera.panByWorld(next.x - here.x, 0);
        expect(store.hoverTile).toEqual({ i: 3, j: 5 });
        fire(canvas, 'pointerdown', at.x, at.y);
        camera.panByWorld(next.x - here.x, 0);
        fire(canvas, 'pointerup', at.x, at.y);
        expect(map.data[3].slice(5, 8).map((t) => t.tile)).toEqual(['water', 'water', 'none']);
    });

    it('lets the minimap take the press in every mode and leaves the hover alone meanwhile', () => {
        const { canvas, store, map, camera, scene } = attach();
        store.setInteractive(true);
        store.setSelectedColorId('water');
        const mini = minimapSize(scene.size, map);
        const y = 600 - mini.height / 2;
        hover(canvas, mini.width / 2, y);
        fire(canvas, 'pointerdown', mini.width / 2, y);
        fire(canvas, 'pointermove', mini.width / 4, y);
        fire(canvas, 'pointerup', mini.width / 4, y);
        expect(camera.state).not.toEqual({ x: 0, y: -40, zoom: 1 });
        expect(store.hoverTile).toBeNull();
        expect(map.data.flat().some((t) => t.tile === 'water')).toBe(false);
    });

    it('draws the minimap last, in screen space', () => {
        const { canvas, store, detach } = attach();
        flushFrames();
        const fills = () =>
            callsOf(canvas)
                .filter((c) => c.name === 'fillRect')
                .map((c) => c.args.slice(0, 2));
        callsOf(canvas).length = 0;
        store.toggleShowMinimap();
        flushFrames();
        expect(fills()).toHaveLength(1);
        callsOf(canvas).length = 0;
        store.toggleShowMinimap();
        flushFrames();
        expect(fills()).toContainEqual([0, 500]);
        detach();
    });
});

describe('text helpers', () => {
    it('picks a readable text colour and limits descriptions to a few lines', () => {
        expect(textColorFor('#eeeeee')).toBe('#111111');
        expect(textColorFor('#101010')).toBe('#ffffff');
        expect(textColorFor(undefined)).toBe('#ffffff');
        const lines = descriptionLines('word '.repeat(200));
        expect(lines.length).toBeLessThanOrEqual(4);
        expect(lines[lines.length - 1].endsWith('…')).toBe(true);
    });
});
