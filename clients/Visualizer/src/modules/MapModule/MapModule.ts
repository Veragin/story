import type { TMapDto, TMapFile, TVersion } from '@story/protocol';
import { ApiError } from '../../core/http/ApiError';
import type { TMapApi } from './mapApi';

type TMapModuleOptions = {
    api: TMapApi;
};

export class MapModule {
    private readonly api: TMapApi;

    constructor({ api }: TMapModuleOptions) {
        this.api = api;
    }

    get = (mapId: string): Promise<TMapDto> => this.api.getMap({ mapId });

    // null while the map has no file
    find = async (mapId: string): Promise<TMapDto | null> => {
        try {
            return await this.get(mapId);
        } catch (e) {
            if (e instanceof ApiError && e.isNotFound) return null;
            throw e;
        }
    };

    // `version: ''` creates the file
    save = (mapId: string, version: TVersion, map: TMapFile): Promise<TMapDto> =>
        this.api.updateMap({ mapId }, { ...map, version });

    remove = async (mapId: string, version: TVersion): Promise<void> => {
        await this.api.deleteMap({ mapId }, { version });
    };
}
