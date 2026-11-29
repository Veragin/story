import { makeAutoObservable } from 'mobx';
import type { Camera, TPoint, TSize } from '../../../canvas';
import { getUiState, setUiState } from '../../../core/uiState';
import { createColorId } from './palette';
import { MAX_BRUSH_SIZE } from './tileConstants';
import { findNeighbor, isInsideMap, mapWorldBounds, minimapSize } from './tileGeometry';
import type { TMapDocument, TMapTile, TTile, TTileTool } from './types';

export interface IMapHost {
    readonly map: TMapDocument | null;
    readonly camera: Camera;
    onMapEdited(): void;
}

type TTileUiState = { tool: TTileTool; colorId: string; brushSize: number; showMinimap: boolean };
const UI_STATE_KEY = 'map:tiles';

export class MapStore {
    tool: TTileTool;
    selectedColorId: string;
    brushSize: number;
    showMinimap: boolean;
    selectedTile: TTile | null = null;
    hoverTile: TTile | null = null;
    interactive = false;
    revision = 0;

    constructor(readonly host: IMapHost) {
        const saved = getUiState<Partial<TTileUiState>>(UI_STATE_KEY, {});
        this.tool = saved.tool === 'select' ? 'select' : 'paint';
        this.selectedColorId = typeof saved.colorId === 'string' ? saved.colorId : 'grass';
        this.brushSize = clampBrush(saved.brushSize ?? 2);
        this.showMinimap = saved.showMinimap ?? true;

        makeAutoObservable(this, { host: false }, { autoBind: true });
    }

    get data(): TMapDocument | null {
        return this.host.map;
    }

    get camera(): Camera {
        return this.host.camera;
    }

    setTool = (tool: TTileTool) => {
        this.tool = tool;
        this.persist();
    };

    setSelectedColorId = (colorId: string) => {
        this.selectedColorId = colorId;
        this.persist();
    };

    setBrushSize = (size: number) => {
        this.brushSize = clampBrush(size);
        this.persist();
    };

    toggleShowMinimap = () => {
        this.showMinimap = !this.showMinimap;
        this.persist();
    };

    setSelectedTile = (tile: TTile | null) => {
        this.selectedTile = tile;
    };

    setHoverTile = (tile: TTile | null) => {
        if (tile?.i === this.hoverTile?.i && tile?.j === this.hoverTile?.j) return;
        this.hoverTile = tile;
    };

    setInteractive = (interactive: boolean) => {
        this.interactive = interactive;
        if (!interactive) this.hoverTile = null;
    };

    isOnMinimap = (screen: TPoint, size: TSize): boolean => {
        const map = this.data;
        if (!map || !this.showMinimap) return false;
        const mini = minimapSize(size, map);
        return screen.x < mini.width && screen.y > size.height - mini.height;
    };

    moveByMinimap = (screen: TPoint, size: TSize) => {
        const map = this.data;
        if (!map) return;
        const mini = minimapSize(size, map);
        const bounds = mapWorldBounds(map);
        const fx = Math.min(1, Math.max(0, screen.x / mini.width));
        const fy = Math.min(1, Math.max(0, (screen.y - (size.height - mini.height)) / mini.height));
        this.camera.centerOn({ x: bounds.x + fx * bounds.width, y: bounds.y + fy * bounds.height }, size);
    };

    getTile = (tile: TTile): TMapTile | undefined => this.data?.data[tile.i]?.[tile.j];

    paint = (center: TTile): boolean => {
        const map = this.data;
        if (!map || !map.palette[this.selectedColorId]) return false;
        let changed = false;
        for (const t of findNeighbor(center.i, center.j, this.brushSize, map.height, map.width)) {
            const tile = map.data[t.i]?.[t.j];
            if (tile && tile.tile !== this.selectedColorId) {
                tile.tile = this.selectedColorId;
                changed = true;
            }
        }
        if (changed) this.edited();
        return changed;
    };

    setTileText = (at: TTile, patch: Partial<Pick<TMapTile, 'label' | 'description'>>) => {
        const tile = this.getTile(at);
        if (!tile) return;
        for (const key of ['label', 'description'] as const) {
            if (!(key in patch)) continue;
            const value = patch[key];
            if (value) tile[key] = value;
            else delete tile[key];
        }
        this.edited();
    };

    setPaletteColor = (colorId: string, entry: { name: string; color: string }) => {
        const map = this.data;
        if (!map) return;
        map.palette[colorId] = { ...entry };
        this.selectedColorId = colorId;
        this.persist();
        this.edited();
    };

    addPaletteColor = (entry: { name: string; color: string }) => {
        const map = this.data;
        if (!map) return;
        this.setPaletteColor(createColorId(map.palette, entry.name), entry);
    };

    deleteColor = () => {
        const map = this.data;
        const colorId = this.selectedColorId;
        if (!map || colorId === 'none') return;
        delete map.palette[colorId];
        for (const row of map.data) {
            for (const tile of row) {
                if (tile.tile === colorId) tile.tile = 'none';
            }
        }
        this.selectedColorId = 'none';
        this.persist();
        this.edited();
    };

    onDataReplaced = () => {
        const map = this.data;
        if (map && this.selectedTile && !isInsideMap(map, this.selectedTile)) this.selectedTile = null;
        if (map && this.hoverTile && !isInsideMap(map, this.hoverTile)) this.hoverTile = null;
        this.revision++;
    };

    private edited() {
        this.revision++;
        this.host.onMapEdited();
    }

    private persist() {
        setUiState<TTileUiState>(UI_STATE_KEY, {
            tool: this.tool,
            colorId: this.selectedColorId,
            brushSize: this.brushSize,
            showMinimap: this.showMinimap,
        });
    }
}

const clampBrush = (size: number) => Math.max(1, Math.min(MAX_BRUSH_SIZE, Math.round(size) || 1));
