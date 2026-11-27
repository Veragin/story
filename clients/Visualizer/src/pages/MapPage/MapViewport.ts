import { makeAutoObservable, observable } from 'mobx';
import { Camera, type TCameraState, type TPoint, type TSize } from '../../canvas';
import { loadCamera, persistCamera } from '../../core/persistedCamera';
import { MAP_BORDER, MAX_ZOOM, MIN_ZOOM } from './tiles/MapEngine/constants';
import { mapWorldBounds } from './tiles/MapEngine/utils';
import type { TMapDocument } from './tiles/types';
import { CAMERA_SAVE_MS } from './mapTypes';

type TMapViewportOptions = {
    cameraKey: string;
    persist: boolean;
    map: () => TMapDocument | null;
};

const isCameraState = (v: unknown): v is TCameraState =>
    typeof v === 'object' &&
    v !== null &&
    'x' in v &&
    'y' in v &&
    'zoom' in v &&
    Number.isFinite(v.x) &&
    Number.isFinite(v.y) &&
    typeof v.zoom === 'number' &&
    Number.isFinite(v.zoom) &&
    v.zoom > 0;

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? v : Math.min(hi, Math.max(lo, v)));

export class MapViewport {
    readonly camera: Camera;
    readonly hasSavedCamera: boolean;
    size: TSize = { width: 0, height: 0 };

    private readonly options: TMapViewportOptions;
    private fitted = false;

    constructor(options: TMapViewportOptions) {
        this.options = options;
        const savedCamera = options.persist ? loadCamera(options.cameraKey, isCameraState) : null;
        this.hasSavedCamera = savedCamera !== null;
        this.camera = new Camera({
            ...(savedCamera ?? { zoom: 1 }),
            minZoom: MIN_ZOOM,
            maxZoom: MAX_ZOOM,
            constrain: (next) => this.constrain(next),
        });
        makeAutoObservable<MapViewport, 'options' | 'fitted'>(
            this,
            { camera: false, options: false, fitted: false, size: observable.ref },
            { autoBind: true }
        );
    }

    persist(): () => void {
        if (!this.options.persist) return () => undefined;
        return persistCamera({
            key: this.options.cameraKey,
            delayMs: CAMERA_SAVE_MS,
            camera: this.camera,
            read: () => this.camera.state,
            // an untouched camera must not suppress the next mount's fit
            onRelease: 'saveIfMoved',
        });
    }

    setSize(size: TSize) {
        this.size = size;
        this.ensureInitialView();
    }

    ensureInitialView() {
        if (this.fitted || this.hasSavedCamera || !this.options.map() || this.size.width <= 0) return;
        this.fitted = true;
        this.fit();
    }

    center(): TPoint {
        return this.camera.screenToWorld({ x: this.size.width / 2, y: this.size.height / 2 });
    }

    fit() {
        const map = this.options.map();
        if (!map || this.size.width <= 0) return;
        this.camera.fitRect(mapWorldBounds(map), this.size, 20);
    }

    private constrain(next: TCameraState): TCameraState {
        const map = this.options.map();
        if (!map) return next;
        const b = mapWorldBounds(map);
        const viewW = this.size.width / next.zoom;
        const viewH = this.size.height / next.zoom;
        const padX = Math.min(MAP_BORDER, b.width / 2);
        const padY = Math.min(MAP_BORDER, b.height / 2);
        return {
            ...next,
            x: clamp(next.x, b.x - viewW + padX, b.x + b.width - padX),
            y: clamp(next.y, b.y - viewH + padY, b.y + b.height - padY),
        };
    }
}
