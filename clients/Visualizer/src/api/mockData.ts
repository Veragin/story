import type {
    TCatalogEntryDto,
    TChapterDto,
    TChapterLayoutFile,
    TMapFile,
    TFieldDesc,
    TPassageDto,
    TStructureDto,
    TTimelineLayoutFile,
    TTypeRef,
    TTriggerDto,
} from '@story/protocol';
import type { TSeed } from '../core/mock/mockHelpers';
import type { TEntitiesSeed } from '../modules/EntitiesModule/entitiesMock';
import type { TStructureSeed } from '../modules/StructureModule/structureMock';
import type { TEngineSeed } from '../modules/EngineModule/engineMock';
import type { TMapSeed } from '../modules/MapModule/mapMock';
import { createEngineSeed } from '../modules/EngineModule/engineSeed';

// hand-written copy: the client must not import `@story/data` at runtime

export type TMockSeed = TStructureSeed &
    TEntitiesSeed &
    TEngineSeed &
    TMapSeed & {
        chapters: TSeed<TChapterDto>[];
        passages: TSeed<TPassageDto>[];
        triggers: TSeed<TTriggerDto>[];
        timelineLayout: TTimelineLayoutFile | null;
        chapterLayouts: Record<string, TChapterLayoutFile>;
    };

const chapterFile = (ch: string) => `data/chapters/${ch}/${ch}.chapter.ts`;
const passageFile = (ch: string, char: string, file: string) => `data/chapters/${ch}/${char}.passages/${file}`;

const field = (key: string, type: TTypeRef, optional = false): TFieldDesc => ({ key, type, optional });

const locked = (key: string, type: TTypeRef, optional = false): TFieldDesc => ({ key, type, optional, locked: true });

const TIME_ASD: TTypeRef = {
    t: 'object',
    fields: [field('time', { t: 'number' }), field('asd', { t: 'string' })],
};

const KNOWS_MAGIC: TFieldDesc[] = [field('knowsMagic', { t: 'boolean' })];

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

export const createMockSeed = (): TMockSeed => ({
    ...createEngineSeed(),
    chapters: [
        {
            chapterId: 'village',
            file: chapterFile('village'),
            exportName: 'villageChapter',
            docComment: 'Thomas learns about the robbery at the noble house.',
            title: 'Village Chapter',
            description: 'A village chapter is happening',
            timeRange: { start: '2.1. 8:00', end: '5.1. 8:00' },
            location: 'village',
            children: [],
            triggerIds: ['nobleHouseRobbery'],
            init: { mojePromena: { time: 0, asd: 'asd' } },
            dataType: {
                name: 'TVillageChapterData',
                code: '{\n    mojePromena: {\n        time: number;\n        asd: string;\n    };\n}',
                fields: [field('mojePromena', TIME_ASD)],
            },
            characters: [
                {
                    characterId: 'thomas',
                    passageCount: 3,
                    passageIds: ['village-thomas-cool', 'village-thomas-forest', 'village-thomas-intro'],
                },
            ],
        },
        {
            chapterId: 'kingdom',
            file: chapterFile('kingdom'),
            exportName: 'kingdomChapter',
            docComment: '',
            title: 'Kingdom Chapter',
            description: 'A Kingdom chapter is happening',
            timeRange: { start: '2.1. 8:00', end: '5.1. 8:00' },
            location: 'village',
            children: [{ condition: 'asdasd', chapterId: 'village' }],
            triggerIds: [],
            init: { mojePromena: { time: 0, asd: 'asd' } },
            dataType: {
                name: 'TKingdomChapterData',
                code: '{\n    mojePromena: {\n        time: number;\n        asd: string;\n    };\n}',
                fields: [field('mojePromena', TIME_ASD)],
            },
            characters: [
                {
                    characterId: 'annie',
                    passageCount: 2,
                    passageIds: ['kingdom-annie-intro', 'kingdom-annie-palace'],
                },
                { characterId: 'thomas', passageCount: 1, passageIds: ['kingdom-thomas-visit'] },
            ],
        },
        {
            chapterId: 'wedding',
            file: chapterFile('wedding'),
            exportName: 'weddingChapter',
            docComment: '',
            title: 'Wedding Chapter',
            description: '',
            timeRange: { start: '5.1. 9:00', end: '6.1. 8:00' },
            location: 'kingdom',
            children: [],
            triggerIds: [],
            init: {},
            dataType: { name: 'TWeddingChapterData', code: '{}', fields: [] },
            characters: [],
        },
    ],

    passages: [
        {
            passageId: 'village-thomas-intro',
            chapterId: 'village',
            characterId: 'thomas',
            localId: 'intro',
            file: passageFile('village', 'thomas', 'intro.ts'),
            exportName: 'introPassage',
            params: [],
            docComment: 'Thomas wakes up on the forest path and decides where to go.',
            type: 'screen',
            title: 'Intro',
            image: 'Thomas, a young hunter in a brown tunic, standing on a misty forest path.',
            body: [
                {
                    condition: { code: 'true' },
                    text: 'text',
                    links: [
                        {
                            text: 'Lets go to the forest',
                            passageId: 'village-thomas-forest',
                            cost: { time: { seconds: 600 } },
                            autoPriortiy: 1,
                        },
                    ],
                },
            ],
        },
        {
            passageId: 'village-thomas-forest',
            chapterId: 'village',
            characterId: 'thomas',
            localId: 'forest',
            file: passageFile('village', 'thomas', 'forest.ts'),
            exportName: 'forestPassage',
            params: ['s'],
            docComment: '',
            execute: {
                code: '() => {\n    if (s.characters.annie.health < 50) {\n        s.characters.annie.health += 50;\n    }\n}',
                description: 'Annie gets healed when she is weak.',
            },
            type: 'screen',
            title: 'Forest',
            image: 'Thomas, a young hunter in a brown tunic, standing on a misty forest path.',
            body: [
                {
                    condition: { code: 'true' },
                    text: 'text',
                    links: [
                        {
                            text: 'Lets hunt',
                            passageId: 'village-thomas-intro',
                            cost: { code: 's.time.s < 10 ? DeltaTime.fromMin(1) : DeltaTime.fromMin(2)' },
                            autoPriortiy: 2,
                        },
                    ],
                },
            ],
        },
        {
            passageId: 'village-thomas-cool',
            chapterId: 'village',
            characterId: 'thomas',
            localId: 'cool',
            file: passageFile('village', 'thomas', 'cool.finish.ts'),
            exportName: 'default',
            params: [],
            docComment: '',
            type: 'finish',
            nextPassageId: 'village-thomas-',
        },
        {
            passageId: 'kingdom-annie-intro',
            chapterId: 'kingdom',
            characterId: 'annie',
            localId: 'intro',
            file: passageFile('kingdom', 'annie', 'intro.ts'),
            exportName: 'introPassage',
            params: ['s'],
            docComment: '',
            type: 'screen',
            title: 'Intro',
            image: '',
            body: [
                {
                    condition: { code: 's.characters.annie.health > 0' },
                    text: 'text',
                    links: [
                        {
                            text: 'Lets go to the forest',
                            passageId: 'kingdom-annie-palace',
                            cost: { time: { seconds: 600 }, items: [{ id: 'berries', amount: 1 }] },
                            autoPriortiy: 1,
                        },
                    ],
                },
            ],
        },
        {
            passageId: 'kingdom-annie-palace',
            chapterId: 'kingdom',
            characterId: 'annie',
            localId: 'palace',
            file: passageFile('kingdom', 'annie', 'palace.ts'),
            exportName: 'palacePassage',
            params: [],
            docComment: '',
            type: 'screen',
            title: 'Palace',
            image: '',
            body: [
                {
                    condition: { code: 'true' },
                    text: 'text',
                    links: [
                        {
                            text: 'Back to intro',
                            passageId: 'kingdom-annie-intro',
                            cost: { seconds: 600 },
                            autoPriortiy: 1,
                        },
                        {
                            text: 'Back to intro with axe',
                            passageId: 'kingdom-annie-intro',
                            cost: { time: { seconds: 6000 }, tools: ['axe'] },
                            autoPriortiy: 5,
                        },
                    ],
                },
            ],
        },
        {
            passageId: 'kingdom-thomas-visit',
            chapterId: 'kingdom',
            characterId: 'thomas',
            localId: 'visit',
            file: passageFile('kingdom', 'thomas', 'visit.screen.ts'),
            exportName: 'visitPassage',
            params: ['s', 'e'],
            docComment: '',
            preamble: 'void s;\nvoid e;',
            type: 'screen',
            title: 'visit',
            image: '',
            body: [
                {
                    text: '',
                    links: [
                        {
                            text: '',
                            passageId: 'kingdom-thomas-visit',
                            cost: { seconds: 600 },
                        },
                    ],
                },
            ],
        },
    ],

    triggers: [
        {
            triggerId: 'nobleHouseRobbery',
            chapterId: 'village',
            file: 'data/chapters/village/triggers.ts',
            exportName: 'nobleHouseRobberyTrigger',
            name: 'nobleHouseRobbery',
            description: 'Noble house robbery',
            time: '1.12 0:0',
            condition: { code: '() => {\n    return true;\n}' },
            action: { code: '() => {}' },
        },
    ],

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

    maps: [createSampleMap()],
    timelineLayout: null,
    chapterLayouts: {},
    structure: createMockStructure(),
    catalogEntries: [raceEntry('elf', 'Elf', 3), raceEntry('dwarf', 'Dwarf', 5)],
});

function createSampleMap(): TMapFile {
    const width = 12;
    const height = 8;
    const data: TMapFile['data'] = [];
    for (let i = 0; i < height; i++) {
        const row: TMapFile['data'][number] = [];
        for (let j = 0; j < width; j++) {
            const tile = i < 2 ? 'water' : j > 8 ? 'mountain' : (i + j) % 5 === 0 ? 'forest' : 'grass';
            row.push({ tile });
        }
        data.push(row);
    }
    data[4][3] = { tile: 'city', label: 'Village', description: 'A few houses and a tavern.' };
    data[3][7] = { tile: 'city', label: 'Castle', description: 'The seat of the kingdom.' };
    return {
        mapId: 'global',
        title: 'World',
        width,
        height,
        data,
        palette: {
            none: { name: 'None', color: '#000000' },
            grass: { name: 'Grass', color: '#D3E671' },
            water: { name: 'Water', color: '#9EC6F3' },
            forest: { name: 'Forest', color: '#89AC46' },
            mountain: { name: 'Mountain', color: '#B7B7B7' },
            city: { name: 'City', color: '#9F5255' },
        },
        locations: {
            village: {
                polygon: [
                    { x: 100, y: 180 },
                    { x: 260, y: 180 },
                    { x: 260, y: 320 },
                    { x: 100, y: 320 },
                ],
                fill: 'rgba(159, 82, 85, 0.35)',
            },
            kingdom: {
                polygon: [
                    { x: 380, y: 120 },
                    { x: 560, y: 140 },
                    { x: 540, y: 300 },
                    { x: 400, y: 280 },
                ],
            },
        },
        maps: [],
    };
}
