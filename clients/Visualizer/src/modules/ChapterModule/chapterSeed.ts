import { field, TIME_ASD } from '../StructureModule/structureSeed';
import type { TChapterSeed } from './chapterMock';

const chapterFile = (ch: string) => `data/chapters/${ch}/${ch}.chapter.ts`;
const passageFile = (ch: string, char: string, file: string) => `data/chapters/${ch}/${char}.passages/${file}`;

export const createChapterSeed = (): TChapterSeed => ({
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
            isReady: false,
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
            isReady: false,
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
            isReady: false,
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
            isReady: false,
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
            isReady: false,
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
            isReady: false,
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
    timelineLayout: null,
    chapterLayouts: {},
});
