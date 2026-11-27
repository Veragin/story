import { makeAutoObservable, observable, runInAction } from 'mobx';
import { GLOBAL_MAP_ID, type TChangeEvent, type TMapDto } from '@story/protocol';
import { isOneOf } from '@story/shared';
import type { TModules } from '../../app/useModules';
import type { MapModule } from '../../modules/MapModule/MapModule';
import { errorMessage } from '../../core/http/errorMessage';
import { isStaleError } from '../../core/http/staleConflict';
import { AutoSaver, type TStaleResolution } from '../../core/AutoSaver';
import { Subscriptions } from '../../core/events/Subscriptions';
import { getUiState, setUiState } from '../../core/uiState';
import { isMapDto } from '../../domain/dtoGuards';
import { createDefaultMapData } from './tiles/createDefaultMapData';
import { MapStore, type IMapHost } from './tiles/MapStore';
import type { TMapDocument } from './tiles/types';
import { mergeMaps, sameMap, toMapDocument } from './mergeMap';
import { LocationsStore } from './LocationsStore';
import { MapViewport } from './MapViewport';
import {
    AUTOSAVE_MS,
    MAP_MODES,
    MAX_STALE_RETRIES,
    UI_CAMERA_KEY,
    UI_MODE_KEY,
    type ILocationsHost,
    type TMapMode,
    type TMapNotice,
    type TMapPageStoreOptions,
} from './mapTypes';

export class MapPageStore implements IMapHost, ILocationsHost {
    readonly modules: TModules;
    readonly mapId: string;
    readonly viewport: MapViewport;
    readonly locations: LocationsStore;
    readonly tiles: MapStore;

    loadState: 'loading' | 'ready' | 'missing' | 'error' = 'loading';
    loadError: string | null = null;
    // shallow: thousands of tiles; watch `revision`
    map: TMapDocument | null = null;
    // '' = no map.json yet
    version = '';
    revision = 0;
    mode: TMapMode;
    notice: TMapNotice | null = null;

    private readonly maps: MapModule;
    private readonly persist: boolean;
    private readonly saver: AutoSaver;
    private readonly subscriptions: Subscriptions;
    private emptySize: { width: number; height: number } | null = null;
    private base: TMapDocument | null = null;
    private refetchAfterSave = false;
    private stopped = false;

    constructor(options: TMapPageStoreOptions) {
        this.modules = options.modules;
        this.maps = options.modules.map;
        this.mapId = options.mapId ?? GLOBAL_MAP_ID;
        this.persist = options.persistUiState ?? true;

        const savedMode = this.persist ? getUiState<string>(UI_MODE_KEY, 'view') : 'view';
        this.mode = isOneOf(savedMode, MAP_MODES) ? savedMode : 'view';
        this.viewport = new MapViewport({
            cameraKey: this.isGlobal ? UI_CAMERA_KEY : `${UI_CAMERA_KEY}:${this.mapId}`,
            persist: this.persist,
            map: () => this.map,
        });
        this.locations = new LocationsStore({
            host: this,
            viewport: this.viewport,
            modules: options.modules,
            ui: options.ui,
            askDelete: options.askDelete,
        });
        this.tiles = new MapStore(this);
        this.tiles.setInteractive(this.mode === 'tiles');
        this.saver = new AutoSaver({
            delayMs: options.autosaveMs ?? AUTOSAVE_MS,
            maxStaleRetries: MAX_STALE_RETRIES,
            save: () => this.saveMap(),
            onStale: (e) => this.mergeStale(e),
            afterSave: () => this.refetchIfAsked(),
        });
        this.subscriptions = new Subscriptions({
            events: options.modules.events,
            subscribe: (events) => [
                events.subscribe('map', (e) => this.onMapEvent(e)),
                events.subscribe('entity', (e) => this.locations.onEntityEvent(e)),
            ],
            resync: () => {
                void this.refetchMap();
                void this.locations.load();
            },
            acquire: () => [this.viewport.persist(), () => this.stop()],
            onStart: () => {
                this.stopped = false;
                void this.load();
            },
        });

        makeAutoObservable<
            MapPageStore,
            'maps' | 'persist' | 'saver' | 'subscriptions' | 'emptySize' | 'base' | 'refetchAfterSave' | 'stopped'
        >(
            this,
            {
                modules: false,
                viewport: false,
                locations: false,
                tiles: false,
                maps: false,
                persist: false,
                saver: false,
                subscriptions: false,
                emptySize: false,
                base: false,
                refetchAfterSave: false,
                stopped: false,
                camera: false,
                hasUnsavedChanges: false,
                map: observable.ref,
                notice: observable.ref,
            },
            { autoBind: true }
        );
    }

    start = (): (() => void) => this.subscriptions.start();

    private stop() {
        this.stopped = true;
        this.tiles.detach();
        void this.saver.flush();
    }

    get camera() {
        return this.viewport.camera;
    }

    get isGlobal() {
        return this.mapId === GLOBAL_MAP_ID;
    }

    get editable() {
        return this.mode !== 'view';
    }

    get saveStatus() {
        return this.saver.status;
    }

    get saveError() {
        return this.saver.error;
    }

    get hasUnsavedChanges() {
        return this.saver.hasUnsavedChanges;
    }

    load = async () => {
        runInAction(() => {
            this.loadState = 'loading';
            this.loadError = null;
        });
        try {
            await Promise.all([this.loadMap(), this.locations.load()]);
            runInAction(() => (this.loadState = 'ready'));
            this.viewport.ensureInitialView();
        } catch (e) {
            runInAction(() => {
                this.loadState = e instanceof MissingMapError ? 'missing' : 'error';
                this.loadError = errorMessage(e);
            });
        }
    };

    private loadMap = async () => {
        const dto = await this.maps.find(this.mapId);
        if (dto) {
            this.applyRemote(dto, 'replace');
            return;
        }
        if (!this.isGlobal) throw new MissingMapError();
        // the server answers an empty map itself; the mock 404s
        const { story } = this.modules;
        await story.load();
        this.emptySize = story.info?.access === 'edit' ? story.info.mapSize : null;
        this.applyRemote(null, 'replace');
    };

    private applyRemote(dto: TMapDto | null, how: 'replace' | 'merge') {
        const remote = dto ? toMapDocument(dto) : null;
        const local = this.map;
        if (how === 'merge' && local) {
            this.map = remote ? mergeMaps(this.base, local, remote) : local;
        } else {
            this.map =
                remote ?? createDefaultMapData(this.mapId, _('World'), this.emptySize?.width, this.emptySize?.height);
            this.saver.markClean();
        }
        this.base = remote ? structuredClone(remote) : null;
        this.version = dto?.version ?? '';
        this.locations.dropSelectionOffMap();
        this.revision++;
        this.tiles.onDataReplaced();
    }

    refetchMap = async () => {
        if (this.stopped) return;
        if (this.saver.isSaving) {
            this.refetchAfterSave = true;
            return;
        }
        let dto: TMapDto | null;
        try {
            dto = await this.maps.find(this.mapId);
        } catch (e) {
            this.setNotice({ kind: 'error', text: _('Could not refresh the map: %s', errorMessage(e)) });
            return;
        }
        if (!dto && !this.isGlobal) {
            runInAction(() => (this.loadState = 'missing'));
            return;
        }
        if (this.saver.isSaving) {
            // a save started while fetching: it knows better, refetch once it is done
            this.refetchAfterSave = true;
            return;
        }
        if (dto && dto.version === this.version) return;
        if (this.saver.isDirty) {
            this.applyRemote(dto, 'merge');
            this.setNotice({
                kind: 'info',
                text: _('The map changed on disk; your unsaved edits were merged into it.'),
            });
            this.saver.markDirty();
        } else {
            this.applyRemote(dto, 'replace');
        }
    };

    private onMapEvent(e: TChangeEvent) {
        if (e.id === this.mapId) void this.refetchMap();
        this.locations.onMapEvent(e);
    }

    setMode = (mode: TMapMode) => {
        if (mode === this.mode) return;
        this.mode = mode;
        if (mode !== 'locations') this.locations.select(null);
        this.tiles.setInteractive(mode === 'tiles');
        if (this.persist) setUiState(UI_MODE_KEY, mode);
    };

    onMapEdited = () => {
        if (!this.map) return;
        this.revision++;
        this.saver.markDirty();
    };

    flush = (): Promise<void> => this.saver.flush();

    retrySave = (): Promise<void> => this.saver.retry();

    setNotice = (notice: TMapNotice | null) => {
        this.notice = notice;
    };

    private async saveMap() {
        const map = this.map;
        if (!map) return;
        const snapshot = structuredClone(map);
        const saved = await this.maps.save(this.mapId, this.version, snapshot);
        runInAction(() => {
            this.base = snapshot;
            this.version = saved.version;
        });
    }

    private mergeStale(e: unknown): TStaleResolution | null {
        if (!isStaleError(e, isMapDto)) return null;
        this.applyRemote(e.current, 'merge');
        if (sameMap(this.map, this.base)) return 'settled';
        this.setNotice({
            kind: 'info',
            text: _('The map changed on disk while you were editing; your edits were merged into it.'),
        });
        return 'retry';
    }

    private async refetchIfAsked() {
        if (!this.refetchAfterSave) return;
        this.refetchAfterSave = false;
        await this.refetchMap();
    }
}

class MissingMapError extends Error {
    constructor() {
        super(_('This location has no map yet'));
    }
}
