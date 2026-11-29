import '@story/shared';
import { describe, expect, it } from 'vitest';
import type { TLocationDto } from '@story/protocol';
import { createDefaultMapData } from '../tiles/createDefaultMapData';
import { mergeMaps } from '../mergeMap';
import { locationPatch, toLocalCharacters, toLocationDraft } from '../LocationEditor/draft';
import { mergeDraft } from '../../../core/DraftResource/mergeDraft';

const clone = <T>(v: T): T => structuredClone(v);

describe('mergeMaps', () => {
    const base = createDefaultMapData('global', 'World', 4, 3);
    base.locations.a = { polygon: [{ x: 0, y: 0 }] };
    base.locations.b = { polygon: [{ x: 1, y: 1 }] };

    it('takes local edits over remote ones and remote ones elsewhere', () => {
        const local = clone(base);
        const remote = clone(base);
        local.data[0][0] = { tile: 'grass' };
        remote.data[0][0] = { tile: 'water' };
        remote.data[2][3] = { tile: 'forest', description: 'x' };
        delete local.locations.a;
        remote.locations.b = { polygon: [{ x: 9, y: 9 }] };
        remote.locations.c = { polygon: [{ x: 5, y: 5 }] };
        local.palette.ice = { name: 'Ice', color: '#fff' };
        remote.title = 'Renamed';

        const merged = mergeMaps(base, local, remote);
        expect(merged.data[0][0].tile).toBe('grass');
        expect(merged.data[2][3]).toEqual({ tile: 'forest', description: 'x' });
        expect(merged.locations.a).toBeUndefined();
        expect(merged.locations.b.polygon[0].x).toBe(9);
        expect(merged.locations.c).toBeDefined();
        expect(merged.palette.ice).toBeDefined();
        expect(merged.title).toBe('Renamed');
    });

    it('follows a remote resize and keeps local cells that still fit', () => {
        const local = clone(base);
        local.data[1][1] = { tile: 'grass' };
        const remote = createDefaultMapData('global', 'World', 6, 2);
        const merged = mergeMaps(base, local, remote);
        expect([merged.width, merged.height]).toEqual([6, 2]);
        expect(merged.data).toHaveLength(2);
        expect(merged.data[0]).toHaveLength(6);
        expect(merged.data[1][1].tile).toBe('grass');
    });

    it('without a base (the map was never saved), keeps every local change', () => {
        const local = createDefaultMapData('global', 'World', 4, 3);
        local.data[0][1] = { tile: 'grass' };
        local.locations.x = { polygon: [] };
        const remote = clone(base);
        remote.data[2][2] = { tile: 'water' };
        const merged = mergeMaps(null, local, remote);
        expect(merged.data[0][1].tile).toBe('grass');
        expect(merged.data[2][2].tile).toBe('water');
        expect(Object.keys(merged.locations).sort()).toEqual(['a', 'b', 'x']);
    });
});

describe('location form draft', () => {
    const dto: TLocationDto = {
        kind: 'locations',
        id: 'kingdom',
        version: 'v1',
        file: 'data/locations/kingdom.location.ts',
        name: { code: "_('kingdom')" },
        description: 'Big',
        localCharacters: [{ name: 'Pepa', description: { code: 'describe()' } }],
        init: {},
    };

    it('patches only the fields that changed', () => {
        const draft = toLocationDraft(dto);
        expect(locationPatch(dto, draft)).toEqual({});
        const edited = {
            ...draft,
            description: 'Bigger',
            localCharacters: toLocalCharacters([
                { name: 'Pepa', description: { code: 'describe()' } },
                { name: 'Jan', description: '' },
            ]),
        };
        expect(locationPatch(dto, edited)).toEqual({
            description: 'Bigger',
            localCharacters: [
                { name: 'Pepa', description: { code: 'describe()' } },
                { name: 'Jan', description: '' },
            ],
        });
    });

    it('turns the list into code when an item is no longer a local character', () => {
        expect(toLocalCharacters([{ name: 'Pepa', description: 'x' }, { code: 'extra()' }])).toEqual({
            code: "[{ name: 'Pepa', description: 'x' }, extra()]",
        });
    });

    it('keeps the edited fields, takes the rest from disk and names the fields changed on both sides', () => {
        const draft = { ...toLocationDraft(dto), description: 'Mine' };
        const disk: TLocationDto = { ...dto, version: 'v2', name: 'Kingdom', description: 'Theirs' };
        expect(mergeDraft(toLocationDraft(dto), draft, toLocationDraft(disk))).toEqual({
            conflicts: ['description'],
            draft: { name: 'Kingdom', description: 'Mine', localCharacters: dto.localCharacters },
        });
    });
});

describe('location colours', () => {
    it('reads the colour from the stroke, a hex fill or an rgba() fill, else a stable default', async () => {
        const { locationColor, locationStyle, defaultLocationColor } = await import('../locationColors');
        expect(locationColor('a', { polygon: [], stroke: '#336699' })).toBe('#336699');
        expect(locationColor('a', { polygon: [], fill: '#33669973' })).toBe('#336699');
        expect(locationColor('a', { polygon: [], fill: 'rgba(159, 82, 85, 0.35)' })).toBe('#9f5255');
        expect(locationColor('a', { polygon: [] })).toBe(defaultLocationColor('a'));
        expect(locationStyle('#336699')).toEqual({ fill: '#33669973', stroke: '#336699' });
    });
});
