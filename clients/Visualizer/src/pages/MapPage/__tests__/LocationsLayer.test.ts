import '@story/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockModules } from '../../../test-utils/mockModules';
import { PolygonShape, Scene } from '../../../canvas';
import {
    createCanvas,
    doubleClick,
    drag,
    flushFrames,
    installFrames,
    uninstallFrames,
} from '../../../canvas/__tests__/helpers';
import { LocationsLayer } from '../LocationsLayer';
import { MapPageStore } from '../MapPageStore';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { defined } from '../../../test-utils/narrow';

const setup = async () => {
    const { api, modules } = createMockModules();
    const store = new MapPageStore({ modules, ui: createTestStoreUi(), persistUiState: false });
    store.start();
    await vi.waitFor(() => expect(store.loadState).not.toBe('loading'));
    store.viewport.setSize({ width: 800, height: 600 });
    store.camera.set({ x: 0, y: 0, zoom: 1 });
    const canvas = createCanvas(800, 600);
    const scene = new Scene(canvas, { camera: store.camera });
    const open = vi.fn();
    const layer = new LocationsLayer(scene, store, open);
    return { api, store, scene, layer, canvas, open };
};

beforeEach(() => installFrames());
afterEach(() => {
    uninstallFrames();
    document.body.innerHTML = '';
});

describe('LocationsLayer', () => {
    it('draws one polygon per location shape, labelled with the location name', async () => {
        const { layer } = await setup();
        const village = layer.getShape('village');
        expect(village).toBeInstanceOf(PolygonShape);
        expect(village?.label).toBe('Village');
        expect(layer.getShape('kingdom')?.label).toBe('kingdom');
    });

    it('follows the mode: view = read-only, locations = editable, tiles = hidden and not hit', async () => {
        const { store, scene } = await setup();
        expect(scene.editable).toBe(false);
        store.setMode('locations');
        expect(scene.editable).toBe(true);
        expect(scene.hitTest({ x: 180, y: 250 })?.id).toBe('location:village');
        store.setMode('tiles');
        expect(scene.layer('locations').visible).toBe(false);
        expect(scene.hitTest({ x: 180, y: 250 })).toBeNull();
        store.setMode('view');
        expect(scene.layer('locations').visible).toBe(true);
    });

    it('opens the modal on double-click, also in view mode', async () => {
        const { canvas, open } = await setup();
        doubleClick(canvas, 180, 250); // inside the village polygon (100..260 × 180..320)
        expect(open).toHaveBeenCalledWith('village');
    });

    it('selects, drags and writes the moved polygon back into the map (autosaved)', async () => {
        vi.useFakeTimers();
        try {
            const { store, canvas, layer, api } = await setup();
            store.setMode('locations');
            drag(canvas, [180, 250], [180, 250], 1); // a click: selects
            expect(store.locations.selectedId).toBe('village');
            drag(canvas, [180, 250], [230, 270]);
            expect(store.map?.locations.village.polygon[0]).toEqual({ x: 150, y: 200 });
            expect(store.saveStatus).toBe('pending');
            await vi.advanceTimersByTimeAsync(1000);
            expect((await api.apis.map.getMap({ mapId: 'global' })).locations.village.polygon[0]).toEqual({
                x: 150,
                y: 200,
            });
            expect(layer.selection.selected?.id).toBe('location:village');
        } finally {
            vi.useRealTimers();
        }
    });

    it('syncs added, recoloured and removed locations from the store', async () => {
        const { store, layer } = await setup();
        store.locations.place('cave', { x: 500, y: 500 });
        expect(layer.getShape('cave')?.label).toMatch(/no location file/);
        store.locations.setColor('village', '#112233');
        flushFrames();
        expect(layer.getShape('village')?.fill).toBe('#11223373');
        expect(layer.getShape('village')?.stroke?.color).toBe('#112233');
        expect(layer.getShape('village')?.labelStyle?.color).toBe('#fff');
        store.locations.setColor('village', '#ffeb3b');
        flushFrames();
        expect(layer.getShape('village')?.labelStyle?.color).toBe('#000');
        store.setMode('locations');
        store.locations.select('village');
        expect(layer.selection.selected?.id).toBe('location:village');
        delete defined(store.map).locations.village;
        store.onMapEdited();
        expect(layer.getShape('village')).toBeUndefined();
        expect(layer.selection.selected).toBeNull();
    });
});
