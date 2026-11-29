import type { TMapDto, TMapFile, TVersion } from '@story/protocol';
import type { TMockContext } from '../../core/mock/mockContext';
import { clone, notFound } from '../../core/mock/mockHelpers';
import type { TMapApi } from './mapApi';

export type TMapSeed = {
    maps: TMapFile[];
};

export type TMapMock = {
    routes: TMapApi;
    load: (seed: TMapSeed) => void;
    removeLocation: (locationId: string) => void;
    bump: (mapId: string) => TVersion | null;
};

export const createMapMock = (ctx: TMockContext): TMapMock => {
    let maps = new Map<string, TMapDto>();

    const mapOf = (mapId: string) => maps.get(mapId) ?? notFound(`map "${mapId}"`);

    const routes: TMapApi = {
        getMap: ({ mapId }) => ctx.reply(() => mapOf(mapId)),
        updateMap: ({ mapId }, { version, ...file }) =>
            ctx.write('updateMap', () => {
                ctx.checkVersion(maps.get(mapId), version);
                const next: TMapDto = { ...file, mapId, version: ctx.nextVersion() };
                maps.set(mapId, next);
                ctx.emit({ kind: 'map', id: mapId, version: next.version, op: version === '' ? 'created' : 'updated' });
                return next;
            }),
        deleteMap: ({ mapId }, { version }) =>
            ctx.write('deleteMap', () => {
                ctx.checkVersion(mapOf(mapId), version);
                maps.delete(mapId);
                ctx.emit({ kind: 'map', id: mapId, version: null, op: 'deleted' });
                return { ok: true as const };
            }),
    };

    // like the server: a deleted location takes its own map and its shape on every other map
    const removeLocation = (locationId: string) => {
        maps.delete(locationId);
        for (const [mapId, m] of maps) {
            if (!(locationId in m.locations)) continue;
            const locations = Object.fromEntries(Object.entries(m.locations).filter(([id]) => id !== locationId));
            maps.set(mapId, { ...m, locations, version: ctx.nextVersion() });
        }
    };

    const bump = (mapId: string): TVersion | null => {
        const map = maps.get(mapId);
        if (!map) return null;
        map.version = ctx.nextVersion();
        return map.version;
    };

    const load = (seed: TMapSeed) => {
        maps = new Map(seed.maps.map((m) => [m.mapId, { ...clone(m), version: ctx.nextVersion() }]));
    };

    return { routes, load, removeLocation, bump };
};
