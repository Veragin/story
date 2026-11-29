import { makeAutoObservable, observable, runInAction } from 'mobx';
import { GLOBAL_MAP_ID, type TChangeEvent, type TLocationDto, type TUpdateEntityBody } from '@story/protocol';
import { validateId } from '@story/shared';
import type { TModules } from '../../app/useModules';
import type { TStoreUi } from '../../shell/storeUi';
import { errorMessage } from '../../core/http/errorMessage';
import { ApiError } from '../../core/http/ApiError';
import { isStaleError } from '../../core/http/staleConflict';
import { displayText } from '../../domain/passageText';
import { idProblemMessage } from '../../components/dialog/idMessages';
import type { TPoint } from '../../canvas';
import { createDefaultMapData } from './tiles/createDefaultMapData';
import { defaultLocationColor, locationStyle } from './locationColors';
import { descendantLocationIds, isOnMap, locationIdPrefix, mapAncestors, parentLocationId } from './locationTree';
import type { MapViewport } from './MapViewport';
import type {
    ILocationsHost,
    TAskDeleteLocation,
    TDeleteLocationChoice,
    TDeleteLocationRequest,
    TDeleteResult,
    TMapSize,
} from './mapTypes';
import { nullOnFailure } from '../../utils/nullOnFailure';

type TLocationsStoreOptions = {
    host: ILocationsHost;
    viewport: MapViewport;
    modules: Pick<TModules, 'entities' | 'map'>;
    ui: Pick<TStoreUi, 'confirm'>;
    askDelete?: TAskDeleteLocation;
};

export class LocationsStore {
    readonly byId = observable.map<string, TLocationDto>([], { deep: false });
    // a location's own map: its version, null when it has none; absent until asked
    readonly maps = observable.map<string, string | null>();
    selectedId: string | null = null;

    private readonly host: ILocationsHost;
    private readonly viewport: MapViewport;
    private readonly modules: TLocationsStoreOptions['modules'];
    private readonly ui: TLocationsStoreOptions['ui'];
    private readonly askDelete: TAskDeleteLocation;

    constructor({ host, viewport, modules, ui, askDelete }: TLocationsStoreOptions) {
        this.host = host;
        this.viewport = viewport;
        this.modules = modules;
        this.ui = ui;
        this.askDelete = askDelete ?? this.confirmDeleteAll;
        makeAutoObservable<LocationsStore, 'host' | 'viewport' | 'modules' | 'ui' | 'askDelete'>(
            this,
            { host: false, viewport: false, modules: false, ui: false, askDelete: false, unplaced: false },
            { autoBind: true }
        );
    }

    load = async () => {
        const list = await this.modules.entities.fetchList('locations');
        runInAction(() => {
            this.byId.replace(list.map((l) => [l.id, l]));
            this.dropSelectionOffMap();
        });
    };

    dropSelectionOffMap() {
        if (this.selectedId && !this.host.map?.locations[this.selectedId]) this.selectedId = null;
    }

    onEntityEvent(e: TChangeEvent) {
        if (!e.id.startsWith('locations/') && e.id !== '*') return;
        const id = e.id.slice('locations/'.length);
        if (e.id === '*' || id === '*' || id === '') {
            void this.load();
        } else if (e.op === 'deleted' || e.version === null) {
            this.byId.delete(id);
        } else {
            void this.refetch(id);
        }
    }

    onMapEvent(e: TChangeEvent) {
        if (this.maps.has(e.id)) this.maps.set(e.id, e.version);
    }

    refetch = async (id: string) => {
        try {
            const dto = await this.modules.entities.fetch('locations', id);
            runInAction(() => this.byId.set(id, dto));
            return dto;
        } catch (e) {
            if (e instanceof ApiError && e.isNotFound) runInAction(() => this.byId.delete(id));
            return undefined;
        }
    };

    name = (id: string) => displayText(this.byId.get(id)?.name, id);

    get unplaced(): TLocationDto[] {
        const shapes = this.host.map?.locations ?? {};
        return [...this.byId.values()].filter((l) => !shapes[l.id] && isOnMap(l.id, this.host.mapId, this.byId));
    }

    select = (id: string | null) => {
        this.selectedId = id;
    };

    setPolygon = (id: string, polygon: TPoint[]) => {
        const shape = this.host.map?.locations[id];
        if (!shape) return;
        shape.polygon = polygon.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
        this.host.onMapEdited();
    };

    setColor = (id: string, color: string) => {
        const shape = this.host.map?.locations[id];
        if (!shape) return;
        Object.assign(shape, locationStyle(color));
        this.host.onMapEdited();
    };

    place = (id: string, center: TPoint = this.viewport.center()) => {
        const map = this.host.map;
        if (!map || map.locations[id]) return;
        const r = Math.max(30, 90 / Math.max(this.viewport.camera.zoom, 0.1));
        map.locations[id] = {
            polygon: [0, 1, 2, 3, 4, 5].map((k) => ({
                x: Math.round(center.x + r * Math.cos((k * Math.PI) / 3)),
                y: Math.round(center.y + r * Math.sin((k * Math.PI) / 3)),
            })),
            ...locationStyle(defaultLocationColor(id)),
        };
        this.selectedId = id;
        this.host.onMapEdited();
    };

    validateId = (id: string): string | null => {
        const problem = validateId(id);
        if (problem) return idProblemMessage(problem);
        if (this.byId.has(id)) return _('Location "%s" already exists', id);
        return null;
    };

    add = async (body: { id: string; name: string; description?: string }, center?: TPoint) => {
        const invalid = this.validateId(body.id);
        if (invalid) throw new Error(invalid);
        const dto = await this.modules.entities.create('locations', {
            id: body.id,
            name: body.name || body.id,
            description: body.description ?? '',
            localCharacters: [],
        });
        runInAction(() => this.byId.set(dto.id, dto));
        this.place(dto.id, center);
        await this.host.flush();
        return dto;
    };

    get idPrefix() {
        return locationIdPrefix(this.host.mapId);
    }

    sublocationIds = (id: string) => descendantLocationIds(id, this.byId.keys());

    childIds = (id: string) => [...this.byId.keys()].filter((other) => isOnMap(other, id, this.byId));

    get ancestorMapIds() {
        return mapAncestors(this.host.mapId, this.byId);
    }

    get parentMapId() {
        return parentLocationId(this.host.mapId, this.byId) ?? GLOBAL_MAP_ID;
    }

    fetchMap = async (id: string): Promise<string | null> => {
        const version = (await this.modules.map.find(id))?.version ?? null;
        runInAction(() => this.maps.set(id, version));
        return version;
    };

    createMap = async (id: string, { width, height }: TMapSize) => {
        const map = createDefaultMapData(id, this.name(id), width, height);
        const dto = await this.modules.map.save(id, '', map);
        runInAction(() => this.maps.set(id, dto.version));
    };

    private confirmDeleteAll = async (request: TDeleteLocationRequest): Promise<TDeleteLocationChoice | null> => {
        const ok = await this.ui.confirm({
            title: _('Delete location %s?', request.name),
            message: request.file
                ? _("This deletes %s and the location's shape on the map.", request.file)
                : _('There is no location file for "%s"; only its shape on the map is removed.', request.locationId),
            danger: true,
        });
        return ok ? { map: true, sublocations: true, location: true } : null;
    };

    remove = async (id: string): Promise<TDeleteResult> => {
        const entity = this.byId.get(id);
        const sublocationIds = this.sublocationIds(id);
        const hasMap = (await nullOnFailure(this.fetchMap(id))) !== null;
        const choice = await this.askDelete({
            locationId: id,
            name: this.name(id),
            file: entity?.file ?? null,
            hasMap,
            sublocationIds,
        });
        if (!choice || (!choice.location && !choice.map && !choice.sublocations)) return 'cancelled';
        this.host.setNotice(null);

        if (choice.location || choice.sublocations) {
            for (const sub of sublocationIds) {
                const result = await this.removeEntity(sub);
                if (result !== 'deleted') return result;
            }
        }
        if (choice.location) {
            const result = await this.removeEntity(id);
            if (result !== 'deleted') return result;
        } else if (choice.map && hasMap) {
            const result = await this.removeMap(id);
            if (result !== 'deleted') return result;
        }
        await this.host.flush();
        return 'deleted';
    };

    private removeMap = async (id: string): Promise<TDeleteResult> => {
        const name = this.name(id);
        try {
            await this.modules.map.remove(id, this.maps.get(id) ?? '');
        } catch (e) {
            if (isStaleError(e)) {
                await this.fetchMap(id);
                this.host.setNotice({
                    kind: 'warning',
                    text: _('The map of %s changed on disk; delete it again.', name),
                });
                return 'failed';
            }
            if (!(e instanceof ApiError && e.isNotFound)) {
                this.host.setNotice({
                    kind: 'error',
                    text: _('Could not delete the map of %s: %s', name, errorMessage(e)),
                });
                return 'failed';
            }
        }
        runInAction(() => this.maps.set(id, null));
        return 'deleted';
    };

    // the server also drops its shape and its own map
    private removeEntity = async (id: string): Promise<TDeleteResult> => {
        const entity = this.byId.get(id);
        const name = this.name(id);
        if (entity) {
            try {
                await this.modules.entities.remove('locations', id, entity.version);
            } catch (e) {
                if (e instanceof ApiError && e.isReferenced) {
                    this.host.setNotice({
                        kind: 'error',
                        text: _('%s is still used and was not deleted:', name),
                        references: e.references,
                    });
                    return 'referenced';
                }
                if (isStaleError(e)) {
                    await this.refetch(id);
                    this.host.setNotice({
                        kind: 'warning',
                        text: _('%s changed on disk; check it and delete again.', name),
                    });
                    return 'failed';
                }
                if (!(e instanceof ApiError && e.isNotFound)) {
                    this.host.setNotice({ kind: 'error', text: _('Could not delete %s: %s', name, errorMessage(e)) });
                    return 'failed';
                }
            }
        }
        runInAction(() => {
            this.byId.delete(id);
            this.maps.set(id, null);
            const map = this.host.map;
            if (map?.locations[id]) {
                delete map.locations[id];
                this.host.onMapEdited();
            }
            if (this.selectedId === id) this.selectedId = null;
        });
        return 'deleted';
    };

    rename = async (id: string, text: string) => {
        const location = this.byId.get(id);
        if (!location || location.name === text) return;
        try {
            await this.save(id, { name: text }, location.version);
        } catch (e) {
            this.host.setNotice({ kind: 'error', text: _('Could not rename %s: %s', id, errorMessage(e)) });
        }
    };

    save = async (id: string, patch: Omit<TUpdateEntityBody<'locations'>, 'version'>, version: string) => {
        const dto = await this.modules.entities.update('locations', id, { ...patch, version });
        runInAction(() => this.byId.set(id, dto));
        return dto;
    };
}
