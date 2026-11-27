import type { TReferenceDto } from '@story/protocol';
import type { TModules } from '../../app/useModules';
import type { TStoreUi } from '../../shell/storeUi';
import type { TMapDocument } from './tiles/types';

export const MAP_MODES = ['view', 'locations', 'tiles'] as const;
export type TMapMode = (typeof MAP_MODES)[number];

export const UI_MODE_KEY = 'map:mode';
export const UI_CAMERA_KEY = 'map:camera';
export const AUTOSAVE_MS = 1000;
export const MAX_STALE_RETRIES = 3;
export const CAMERA_SAVE_MS = 250;

export type TMapNotice = { kind: 'info' | 'warning' | 'error'; text: string; references?: TReferenceDto[] };

export type TDeleteResult = 'deleted' | 'cancelled' | 'referenced' | 'failed';

export type TDeleteLocationRequest = {
    locationId: string;
    name: string;
    file: string | null;
    hasMap: boolean;
    sublocationIds: string[];
};

export type TDeleteLocationChoice = { map: boolean; sublocations: boolean; location: boolean };

export type TAskDeleteLocation = (request: TDeleteLocationRequest) => Promise<TDeleteLocationChoice | null>;

export type TMapSize = { width: number; height: number };

export interface ILocationsHost {
    readonly mapId: string;
    readonly map: TMapDocument | null;
    onMapEdited(): void;
    flush(): Promise<void>;
    setNotice(notice: TMapNotice | null): void;
}

export type TMapPageStoreOptions = {
    modules: TModules;
    ui: Pick<TStoreUi, 'confirm'>;
    mapId?: string;
    askDelete?: TAskDeleteLocation;
    autosaveMs?: number;
    persistUiState?: boolean;
};
