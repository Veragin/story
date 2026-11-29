import '@story/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TCreateEntityBody } from '@story/protocol';
import { createMockSeed, type TMockBackend } from '../../../app/mockBackend';
import { createMockModules } from '../../../test-utils/mockModules';
import { ApiError } from '../../../core/http/ApiError';
import { MapPageStore } from '../MapPageStore';
import type { TMapPageStoreOptions } from '../mapTypes';
import type { TStoreUi } from '../../../shell/storeUi';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { getUiState } from '../../../core/uiState';
import type { StoryEvents } from '../../../core/events/StoryEvents';
import { defined } from '../../../test-utils/narrow';

type TSetup = {
    api: TMockBackend;
    events: StoryEvents;
    store: MapPageStore;
    ui: TStoreUi;
    release: () => void;
};

type TSetupOptions = Pick<TMapPageStoreOptions, 'mapId' | 'askDelete'> & { emptyMap?: boolean; persist?: boolean };

const setup = async (opts: TSetupOptions = {}): Promise<TSetup> => {
    const seed = createMockSeed();
    if (opts.emptyMap) seed.maps = [];
    const { api, events, modules } = createMockModules({ seed });
    const ui = createTestStoreUi();
    const store = new MapPageStore({
        modules,
        ui,
        mapId: opts.mapId,
        askDelete: opts.askDelete,
        persistUiState: opts.persist ?? false,
    });
    const release = store.start();
    await vi.waitFor(() => expect(store.loadState).not.toBe('loading'));
    return { api, events, store, ui, release };
};

// lets the mock's promises and `setTimeout(0)` events run under fake timers
const settle = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('MapPageStore — loading', () => {
    it('loads the map with its version and the location entities', async () => {
        const { store } = await setup();
        expect(store.loadState).toBe('ready');
        expect(store.map?.mapId).toBe('global');
        expect(store.version).not.toBe('');
        expect(store.map?.data).toHaveLength(defined(store.map).height);
        expect(store.map?.data[0]).toHaveLength(defined(store.map).width);
        expect([...store.locations.byId.keys()].sort()).toEqual(['kingdom', 'village']);
        expect(store.locations.name('kingdom')).toBe('kingdom');
        expect(store.saveStatus).toBe('idle');
    });

    it("starts from an empty map of the story's mapSize (rows × columns, not transposed) when there is no map.json, and creates it on the first edit", async () => {
        const { api, store } = await setup({ emptyMap: true });
        const info = await api.apis.story.getStoryInfo({});
        if (info.access !== 'edit') throw new Error('The mock answers the edit info');
        const { width, height } = info.mapSize;
        expect(width).not.toBe(height);
        expect(store.loadState).toBe('ready');
        expect(store.version).toBe('');
        expect(store.map?.width).toBe(width);
        expect(store.map?.height).toBe(height);
        expect(store.map?.data).toHaveLength(height);
        expect(store.map?.data[0]).toHaveLength(width);
        await expect(api.apis.map.getMap({ mapId: 'global' })).rejects.toBeInstanceOf(ApiError);

        store.tiles.setSelectedColorId('grass');
        store.tiles.paint({ i: 2, j: 3 });
        await settle(1000);
        const saved = await api.apis.map.getMap({ mapId: 'global' });
        expect(saved.data[2][3].tile).toBe('grass');
        expect(store.version).toBe(saved.version);
        expect(store.saveStatus).toBe('saved');
    });

    it('reports a load error (e.g. the server route answering 501)', async () => {
        const { api, modules } = createMockModules();
        vi.spyOn(api.apis.map, 'getMap').mockRejectedValue(new ApiError(501, { error: 'not_implemented' }));
        const store = new MapPageStore({ modules, ui: createTestStoreUi(), persistUiState: false });
        store.start();
        await vi.waitFor(() => expect(store.loadState).not.toBe('loading'));
        expect(store.loadState).toBe('error');
        expect(store.loadError).toMatch(/does not implement/);
    });
});

describe('MapPageStore — autosave', () => {
    it('saves once, about 1 s after the last change', async () => {
        const { api, store } = await setup();
        const update = vi.spyOn(api.apis.map, 'updateMap');
        store.tiles.setSelectedColorId('water');
        store.tiles.paint({ i: 4, j: 4 });
        expect(store.saveStatus).toBe('pending');
        await settle(600);
        store.tiles.setTileText({ i: 4, j: 4 }, { label: 'Lake', description: 'Deep and cold.' });
        await settle(600);
        expect(update).not.toHaveBeenCalled();
        await settle(400);
        expect(update).toHaveBeenCalledTimes(1);
        await settle();
        expect(store.saveStatus).toBe('saved');

        const saved = await api.apis.map.getMap({ mapId: 'global' });
        expect(saved.data[4][4]).toEqual({ tile: 'water', label: 'Lake', description: 'Deep and cold.' });
        expect(update.mock.calls[0][1].version).not.toBe(saved.version);
        expect(store.version).toBe(saved.version);
    });

    it('sends the version it is based on and keeps tracking it across saves', async () => {
        const { api, store } = await setup();
        const update = vi.spyOn(api.apis.map, 'updateMap');
        const v0 = store.version;
        store.tiles.paint({ i: 3, j: 3 });
        await settle(1000);
        const v1 = store.version;
        store.tiles.setTileText({ i: 3, j: 3 }, { label: 'x' });
        await settle(1000);
        expect(update.mock.calls.map((c) => c[1].version)).toEqual([v0, v1]);
        expect(store.version).not.toBe(v1);
    });

    it('shows an error and retries on demand', async () => {
        const { api, store } = await setup();
        const update = vi.spyOn(api.apis.map, 'updateMap').mockRejectedValueOnce(new Error('disk full'));
        store.tiles.paint({ i: 3, j: 3 });
        await settle(1000);
        expect(store.saveStatus).toBe('error');
        expect(store.saveError).toBe('disk full');
        await store.retrySave();
        expect(update).toHaveBeenCalledTimes(2);
        expect(store.saveStatus).toBe('saved');
    });

    it('merges on 409 stale: keeps both the other writer’s and the local edits', async () => {
        const { api, store } = await setup();
        // another writer changes a different tile and adds a colour
        const remote = await api.apis.map.getMap({ mapId: 'global' });
        remote.data[0][0] = { tile: 'forest', label: 'Theirs' };
        remote.palette.ice = { name: 'Ice', color: '#ddeeff' };
        await api.apis.map.updateMap({ mapId: 'global' }, remote);

        store.tiles.setSelectedColorId('city');
        store.tiles.paint({ i: 5, j: 5 });
        await settle(1000);
        await settle();

        const saved = await api.apis.map.getMap({ mapId: 'global' });
        expect(saved.data[0][0]).toEqual({ tile: 'forest', label: 'Theirs' });
        expect(saved.palette.ice).toBeDefined();
        expect(saved.data[5][5].tile).toBe('city');
        expect(store.saveStatus).toBe('saved');
        expect(store.version).toBe(saved.version);
        expect(store.notice?.kind).toBe('info');
    });

    it('saves pending edits when the page goes away', async () => {
        const { api, store, release } = await setup();
        store.tiles.paint({ i: 6, j: 6 });
        release();
        await settle();
        const saved = await api.apis.map.getMap({ mapId: 'global' });
        expect(saved.data[6][6].tile).toBe(store.tiles.selectedColorId);
    });
});

describe('MapPageStore — live refresh', () => {
    it('refetches the map in place on an external change', async () => {
        const { api, store } = await setup();
        const map = store.map;
        const remote = await api.apis.map.getMap({ mapId: 'global' });
        remote.data[1][1] = { tile: 'forest', description: 'Edited by hand' };
        await api.apis.map.updateMap({ mapId: 'global' }, remote); // (own-save echo: filtered)
        api.simulateExternalChange('map', 'global');
        await settle();
        expect(store.map).not.toBe(map);
        expect(store.map?.data[1][1].description).toBe('Edited by hand');
        expect(store.saveStatus).toBe('idle');
        expect(store.version).toBe((await api.apis.map.getMap({ mapId: 'global' })).version);
    });

    it('merges an external change into unsaved edits and saves the result', async () => {
        const { api, store } = await setup();
        store.tiles.setSelectedColorId('city');
        store.tiles.paint({ i: 5, j: 5 });
        const remote = await api.apis.map.getMap({ mapId: 'global' });
        remote.data[0][0] = { tile: 'forest' };
        await api.apis.map.updateMap({ mapId: 'global' }, remote);
        api.simulateExternalChange('map', 'global');
        await settle();
        expect(store.map?.data[0][0].tile).toBe('forest');
        expect(store.map?.data[5][5].tile).toBe('city');
        await settle(1000);
        const saved = await api.apis.map.getMap({ mapId: 'global' });
        expect(saved.data[0][0].tile).toBe('forest');
        expect(saved.data[5][5].tile).toBe('city');
    });

    it('refetches a location entity when its file changes', async () => {
        const { api, store } = await setup();
        const before = defined(store.locations.byId.get('village')).version;
        api.simulateExternalChange('entity', 'locations/village');
        await settle();
        expect(defined(store.locations.byId.get('village')).version).not.toBe(before);
    });
});

describe('MapPageStore — modes and view state', () => {
    it('switches modes, hands pointer input to the tiles only in tiles mode, and remembers the mode', async () => {
        const { store, release } = await setup({ persist: true });
        expect(store.mode).toBe('view');
        expect(store.editable).toBe(false);
        expect(store.tiles.interactive).toBe(false);

        store.setMode('locations');
        store.locations.select('village');
        expect(store.editable).toBe(true);
        expect(getUiState('map:mode', null)).toBe('locations');

        store.setMode('tiles');
        expect(store.tiles.interactive).toBe(true);
        expect(store.locations.selectedId).toBeNull();

        store.setMode('view');
        expect(store.tiles.interactive).toBe(false);
        store.camera.set({ x: 12, y: 34, zoom: 2 });
        release();

        const again = new MapPageStore({ modules: store.modules, ui: createTestStoreUi(), persistUiState: true });
        expect(again.mode).toBe('view');
        expect(again.viewport.hasSavedCamera).toBe(true);
    });

    it('fits the map on first show, and an unmoved camera is not remembered (so a remount still fits)', async () => {
        const { store, release } = await setup({ persist: true });
        release();
        expect(getUiState('map:camera', null)).toBeNull();
        const next = new MapPageStore({ modules: store.modules, ui: createTestStoreUi(), persistUiState: true });
        const releaseNext = next.start();
        await vi.waitFor(() => expect(next.loadState).not.toBe('loading'));
        next.viewport.setSize({ width: 800, height: 600 });
        expect(next.camera.zoom).not.toBe(1);
        releaseNext();
    });

    it('keeps the camera in ui-state', async () => {
        const { store } = await setup({ persist: true });
        store.viewport.setSize({ width: 800, height: 600 });
        store.camera.set({ x: 100, y: 50, zoom: 1.5 });
        await settle(300);
        expect(getUiState<{ zoom: number } | null>('map:camera', null)?.zoom).toBe(1.5);
        const next = new MapPageStore({ modules: store.modules, ui: createTestStoreUi(), persistUiState: true });
        expect(next.camera.zoom).toBe(1.5);
        expect(next.viewport.hasSavedCamera).toBe(true);
    });
});

describe('MapPageStore — locations', () => {
    it('adds a location: creates the entity, then its shape in map.json, and selects it', async () => {
        const { api, store } = await setup();
        store.viewport.setSize({ width: 800, height: 600 });
        store.setMode('locations');
        const create = vi.spyOn(api.apis.entities, 'createEntity');
        const update = vi.spyOn(api.apis.map, 'updateMap');
        const dto = await store.locations.add({ id: 'forest', name: 'Dark forest' }, { x: 300, y: 200 });
        expect(dto.id).toBe('forest');
        expect(create.mock.invocationCallOrder[0]).toBeLessThan(update.mock.invocationCallOrder[0]);
        expect((await api.apis.entities.getEntity({ kind: 'locations', id: 'forest' })).name).toBe('Dark forest');
        const saved = await api.apis.map.getMap({ mapId: 'global' });
        expect(saved.locations.forest.polygon.length).toBe(6);
        expect(saved.locations.forest.fill).toMatch(/^#[0-9a-f]{6}73$/i);
        expect(store.locations.selectedId).toBe('forest');
        expect(store.locations.byId.has('forest')).toBe(true);
    });

    it('refuses ids that cannot be file names or already exist', async () => {
        const { store } = await setup();
        expect(store.locations.validateId('dark-forest')).toBeTruthy();
        expect(store.locations.validateId('Forest')).toBeTruthy();
        expect(store.locations.validateId('village')).toBeTruthy();
        expect(store.locations.validateId('darkForest')).toBeNull();
        await expect(store.locations.add({ id: 'dark forest', name: '' })).rejects.toThrow();
    });

    it('places an existing location that has no shape yet', async () => {
        const { api, store } = await setup();
        await api.apis.entities.createEntity({ kind: 'locations' }, { id: 'cave' });
        await store.locations.load();
        expect(store.locations.unplaced.map((l) => l.id)).toEqual(['cave']);
        store.locations.place('cave', { x: 0, y: 0 });
        expect(store.locations.unplaced).toEqual([]);
        await settle(1000);
        expect((await api.apis.map.getMap({ mapId: 'global' })).locations.cave).toBeDefined();
    });

    it('deletes a location after confirmation, entity first, then its shape', async () => {
        const { api, store, ui } = await setup();
        vi.mocked(ui.confirm).mockResolvedValueOnce(false);
        expect(await store.locations.remove('village')).toBe('cancelled');
        expect(store.locations.byId.has('village')).toBe(true);

        expect(await store.locations.remove('village')).toBe('deleted');
        expect(ui.confirm).toHaveBeenCalledTimes(2);
        await expect(api.apis.entities.getEntity({ kind: 'locations', id: 'village' })).rejects.toBeInstanceOf(
            ApiError
        );
        expect((await api.apis.map.getMap({ mapId: 'global' })).locations.village).toBeUndefined();
        expect(store.locations.byId.has('village')).toBe(false);
    });

    it('keeps the location and lists the references on 409 referenced', async () => {
        const { api, store } = await setup();
        vi.spyOn(api.apis.entities, 'deleteEntity').mockRejectedValue(
            new ApiError(409, {
                error: 'referenced',
                references: [
                    { file: 'data/chapters/village/village.chapter.ts', line: 7, text: "location: 'village'" },
                ],
            })
        );
        expect(await store.locations.remove('village')).toBe('referenced');
        expect(store.map?.locations.village).toBeDefined();
        expect(store.locations.byId.has('village')).toBe(true);
        expect(store.notice?.kind).toBe('error');
        expect(store.notice?.references?.[0].line).toBe(7);
        expect(store.saveStatus).toBe('idle');
    });

    it('saves a location through the entity update and tracks its version', async () => {
        const { store } = await setup();
        const before = defined(store.locations.byId.get('village'));
        const saved = await store.locations.save(
            'village',
            {
                localCharacters: [
                    { name: 'Pepa', description: 'Smart' },
                    { name: 'Jan', description: 'Smith' },
                ],
            },
            before.version
        );
        expect(saved.version).not.toBe(before.version);
        expect(store.locations.byId.get('village')?.version).toBe(saved.version);
        expect((await store.modules.entities.fetch('locations', 'village')).localCharacters).toHaveLength(2);
        await expect(store.locations.save('village', { name: 'x' }, before.version)).rejects.toMatchObject({
            isStale: true,
        });
    });

    it('renames a location', async () => {
        const { api, store } = await setup();
        await store.locations.rename('village', 'Town');
        expect(store.locations.name('village')).toBe('Town');
        expect((await api.apis.entities.getEntity({ kind: 'locations', id: 'village' })).name).toBe('Town');
    });

    it('reports a failed rename as a notice', async () => {
        const { api, store } = await setup();
        vi.spyOn(api.apis.entities, 'updateEntity').mockRejectedValue(new Error('disk full'));
        await store.locations.rename('village', 'Town');
        expect(store.notice).toMatchObject({ kind: 'error', text: expect.stringContaining('disk full') });
    });

    it('changes a location colour and polygon through the autosave', async () => {
        const { api, store } = await setup();
        store.locations.setColor('kingdom', '#336699');
        store.locations.setPolygon('kingdom', [
            { x: 0, y: 0 },
            { x: 10.04, y: 0 },
            { x: 10, y: 10 },
        ]);
        await settle(1000);
        const saved = (await api.apis.map.getMap({ mapId: 'global' })).locations.kingdom;
        expect(saved).toEqual({
            polygon: [
                { x: 0, y: 0 },
                { x: 10, y: 0 },
                { x: 10, y: 10 },
            ],
            fill: '#33669973',
            stroke: '#336699',
        });
    });
});

const INN: TCreateEntityBody<'locations'> = { id: 'village_inn', name: 'Inn', description: '', localCharacters: [] };

describe('MapPageStore — location maps', () => {
    const addInn = (api: TMockBackend) => api.apis.entities.createEntity({ kind: 'locations' }, INN);

    it('shows a missing location map as missing until it is added, then edits it', async () => {
        const { api, store } = await setup({ mapId: 'village' });
        expect(store.loadState).toBe('missing');
        expect(await store.locations.fetchMap('village')).toBeNull();

        await store.locations.createMap('village', { width: 5, height: 4 });
        await store.load();
        expect(store.loadState).toBe('ready');
        expect(store.map).toMatchObject({ mapId: 'village', width: 5, height: 4 });
        expect(store.locations.ancestorMapIds).toEqual(['global', 'village']);
        expect(store.locations.idPrefix).toBe('village_');

        await addInn(api);
        await store.locations.load();
        expect(store.locations.unplaced.map((l) => l.id)).toEqual(['village_inn']);
    });

    it('lists only the locations of its own map as unplaced', async () => {
        const { api, store } = await setup();
        await addInn(api);
        await store.locations.load();
        expect(store.locations.unplaced).toEqual([]);
        expect(store.locations.childIds('village')).toEqual(['village_inn']);
    });

    it('deletes only what was chosen: the map, the sublocations, or the location with both', async () => {
        const askDelete = vi.fn<NonNullable<TMapPageStoreOptions['askDelete']>>();
        const { api, store } = await setup({ askDelete });
        await addInn(api);
        await store.locations.load();
        await store.locations.createMap('village', { width: 2, height: 2 });

        askDelete.mockResolvedValueOnce({ map: true, sublocations: false, location: false });
        expect(await store.locations.remove('village')).toBe('deleted');
        expect(askDelete).toHaveBeenLastCalledWith(
            expect.objectContaining({ locationId: 'village', hasMap: true, sublocationIds: ['village_inn'] })
        );
        await expect(api.apis.map.getMap({ mapId: 'village' })).rejects.toBeInstanceOf(ApiError);
        expect(store.locations.byId.has('village_inn')).toBe(true);

        askDelete.mockResolvedValueOnce({ map: false, sublocations: true, location: false });
        expect(await store.locations.remove('village')).toBe('deleted');
        expect(store.locations.byId.has('village_inn')).toBe(false);
        expect(store.locations.byId.has('village')).toBe(true);

        await addInn(api);
        await store.locations.load();
        await store.locations.createMap('village', { width: 2, height: 2 });
        askDelete.mockResolvedValueOnce({ map: false, sublocations: false, location: true });
        expect(await store.locations.remove('village')).toBe('deleted');
        expect([...store.locations.byId.keys()]).toEqual(['kingdom']);
        await expect(api.apis.map.getMap({ mapId: 'village' })).rejects.toBeInstanceOf(ApiError);
        expect(store.map?.locations.village).toBeUndefined();
    });
});
