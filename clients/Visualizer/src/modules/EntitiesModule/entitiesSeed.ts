import type { TFieldDesc } from '@story/protocol';
import { field, TIME_ASD } from '../StructureModule/structureSeed';
import type { TEntitiesSeed } from './entitiesMock';

const KNOWS_MAGIC: TFieldDesc[] = [field('knowsMagic', { t: 'boolean' })];

export const createEntitiesSeed = (): TEntitiesSeed => ({
    characters: [
        {
            kind: 'characters',
            id: 'thomas',
            file: 'data/characters/thomas.ts',
            exportName: 'Thomas',
            name: 'Thomas',
            startPassageId: 'village-thomas-intro',
            init: {
                health: 100,
                inventory: [{ id: 'bow', amount: 1 }],
                location: 'village',
            },
            dataType: { name: 'TThomasCharacterData', code: '{\n    knowsMagic: boolean;\n}', fields: KNOWS_MAGIC },
        },
        {
            kind: 'characters',
            id: 'annie',
            file: 'data/characters/annie.ts',
            exportName: 'Annie',
            name: 'Annie',
            startPassageId: 'kingdom-annie-intro',
            init: {
                health: 100,
                inventory: [{ id: 'berries', amount: 10 }],
                location: 'village',
            },
            dataType: { name: 'TAnnieCharacterData', code: '{\n    knowsMagic: boolean;\n}', fields: KNOWS_MAGIC },
        },
    ],

    npcs: [
        {
            kind: 'npcs',
            id: 'franta',
            file: 'data/npcs/Franta.ts',
            exportName: 'Franta',
            name: 'Franta',
            description: 'Franta is a very old',
            init: { inventory: [], location: 'village', isDead: false },
            dataType: {
                name: 'TFrantaNpcData',
                code: '{\n    asdasd: {\n        time: number;\n        asd: string;\n    };\n}',
                fields: [field('asdasd', TIME_ASD)],
            },
        },
        {
            kind: 'npcs',
            id: 'nobleMan',
            file: 'data/npcs/NobleMan.ts',
            exportName: 'NobleMan',
            name: 'Noble Man',
            description: 'Noble Man is a very rich and powerful',
            init: { inventory: [], location: 'village', isDead: false },
            dataType: {
                name: 'TNobleManNpcData',
                code: '{\n    asdasd: {\n        time: number;\n        asd: string;\n    };\n}',
                fields: [field('asdasd', TIME_ASD)],
            },
        },
    ],

    locations: [
        {
            kind: 'locations',
            id: 'village',
            file: 'data/locations/village.location.ts',
            exportName: 'villageLocation',
            name: 'Village',
            description: 'The village is a small place, with a few houses and a tavern.',
            localCharacters: [{ name: 'Pepa', description: 'Pepa is a very smart' }],
            init: {},
            dataType: {
                name: 'TVillageLocationData',
                code: '{\n    mojePromena: {\n        time: number;\n        asd: string;\n    };\n}',
                fields: [field('mojePromena', TIME_ASD)],
            },
        },
        {
            kind: 'locations',
            id: 'kingdom',
            file: 'data/locations/kingdom.location.ts',
            exportName: 'kingdomLocation',
            name: 'kingdom',
            description: '',
            localCharacters: [],
            init: {},
            dataType: { name: 'TKingdomLocationData', code: '{}', fields: [] },
        },
    ],

    items: [
        {
            kind: 'items',
            id: 'gold',
            file: 'data/items/itemInfo.ts',
            source: 'itemInfo',
            name: 'Gold',
            type: 'value',
            props: {},
        },
        {
            kind: 'items',
            id: 'berries',
            file: 'data/items/foodInfo.ts',
            source: 'foodInfo',
            name: 'Berries',
            type: 'food',
            props: { hungerValue: 5 },
        },
        {
            kind: 'items',
            id: 'axe',
            file: 'data/items/toolInfo.ts',
            source: 'toolInfo',
            name: 'Axe',
            type: 'tool',
            props: { dmg: 10 },
        },
        {
            kind: 'items',
            id: 'wood',
            file: 'data/items/itemInfo.ts',
            source: 'itemInfo',
            name: 'Wood',
            type: 'resource',
            props: {},
        },
        {
            kind: 'items',
            id: 'bow',
            file: 'data/items/itemInfo.ts',
            source: 'itemInfo',
            name: 'Bow',
            type: 'weapon',
            props: { damage: 10, asd: { asd: 'asdas', time: false } },
        },
    ],
});
