import type { TCatalogEntryDto, TFieldDesc, TStructureDto, TTypeRef } from '@story/protocol';
import type { TSeed } from '../../core/mock/mockHelpers';
import type { TStructureSeed } from './structureMock';

export const field = (key: string, type: TTypeRef, optional = false): TFieldDesc => ({ key, type, optional });

const locked = (key: string, type: TTypeRef, optional = false): TFieldDesc => ({ key, type, optional, locked: true });

export const TIME_ASD: TTypeRef = {
    t: 'object',
    fields: [field('time', { t: 'number' }), field('asd', { t: 'string' })],
};

const STRING: TTypeRef = { t: 'string' };

const LOCATION_REF: TTypeRef = { t: 'ref', name: 'Location' };

const INVENTORY: TTypeRef = {
    t: 'array',
    of: {
        t: 'object',
        fields: [field('id', { t: 'ref', name: 'TItem' }), field('amount', { t: 'number' }, true)],
    },
};

const extendableType = (name: string, file: string, fields: TFieldDesc[]) => ({
    version: 'mock',
    file,
    exportName: name,
    name,
    kind: 'type' as const,
    origin: 'extendable' as const,
    fields,
});

const extendableClass = (name: string, file: string, fields: TFieldDesc[]) => ({
    ...extendableType(name, file, fields),
    kind: 'class' as const,
});

const RACES_FILE = 'data/catalogs/races.ts';

const raceEntry = (id: string, name: string, strength: number): TSeed<TCatalogEntryDto> => ({
    kind: 'catalog',
    catalog: 'races',
    type: 'Race',
    id,
    file: RACES_FILE,
    exportName: 'races',
    values: { name, strength },
});

const createMockStructure = (): TStructureDto => ({
    version: 'mock',
    literals: [
        {
            version: 'mock',
            file: 'data/items/itemInfo.ts',
            exportName: 'TItemType',
            name: 'TItemType',
            scope: 'local',
            values: ['value', 'resource', 'tool', 'food', 'weapon'],
        },
    ],
    types: [
        extendableClass('Character', 'types/Character.ts', [
            locked('id', { t: 'code', code: 'Ch' }),
            locked('name', STRING),
            locked('description', STRING, true),
            locked('image', STRING, true),
            locked('startPassageId', { t: 'code', code: 'TCharacterPassageId<Ch>' }, true),
            locked('init', {
                t: 'code',
                code: "Omit<TWorldState['characters'][Ch], 'inventory' | 'ref'> & TInitInventory",
            }),
        ]),
        extendableType('TCharacterData', 'types/Character.ts', [
            locked('location', LOCATION_REF, true),
            locked('health', { t: 'number' }),
            locked('inventory', INVENTORY),
        ]),
        extendableClass('Location', 'types/Location.ts', [
            locked('id', { t: 'code', code: 'L' }),
            locked('name', STRING),
            locked('description', STRING),
            locked('image', STRING, true),
            locked('localCharacters', {
                t: 'array',
                of: { t: 'object', fields: [field('name', STRING), field('description', STRING)] },
            }),
            locked('sublocations', { t: 'array', of: LOCATION_REF }, true),
            locked('mapId', STRING, true),
            locked('init', { t: 'code', code: "Partial<TWorldState['locations'][L]>" }),
        ]),
        extendableClass('Npc', 'types/Npc.ts', [
            locked('id', { t: 'code', code: 'Ch' }),
            locked('name', STRING),
            locked('description', STRING),
            locked('image', STRING, true),
            locked('init', { t: 'code', code: "Omit<TWorldState['npcs'][Ch], 'inventory' | 'ref'> & TInitInventory" }),
        ]),
        extendableType('TNpcData', 'types/Npc.ts', [
            locked('location', LOCATION_REF),
            locked('inventory', INVENTORY),
            locked('isDead', { t: 'boolean' }),
        ]),
        extendableType('TItemInfo', 'data/items/itemInfo.ts', [
            locked('name', STRING),
            locked('type', { t: 'literal', name: 'TItemType' }),
        ]),
        {
            version: 'mock',
            file: 'types/Race.ts',
            exportName: 'Race',
            name: 'Race',
            kind: 'class',
            origin: 'story',
            fields: [field('name', STRING), field('strength', { t: 'number' })],
            catalog: { name: 'races', file: RACES_FILE, idType: 'TRaceId' },
        },
        {
            version: 'mock',
            file: 'types/TStats.ts',
            exportName: 'TStats',
            name: 'TStats',
            kind: 'type',
            origin: 'story',
            fields: [field('strength', { t: 'number' }), field('title', STRING, true)],
        },
    ],
    diagnostics: [],
});

export const createStructureSeed = (): TStructureSeed => ({
    structure: createMockStructure(),
    catalogEntries: [raceEntry('elf', 'Elf', 3), raceEntry('dwarf', 'Dwarf', 5)],
});
