import type { TEntitiesSeed } from '../modules/EntitiesModule/entitiesMock';
import { createEntitiesSeed } from '../modules/EntitiesModule/entitiesSeed';
import type { TStructureSeed } from '../modules/StructureModule/structureMock';
import { createStructureSeed } from '../modules/StructureModule/structureSeed';
import type { TEngineSeed } from '../modules/EngineModule/engineMock';
import { createEngineSeed } from '../modules/EngineModule/engineSeed';
import type { TMapSeed } from '../modules/MapModule/mapMock';
import { createMapSeed } from '../modules/MapModule/mapSeed';
import type { TChapterSeed } from '../modules/ChapterModule/chapterMock';
import { createChapterSeed } from '../modules/ChapterModule/chapterSeed';

export type TMockSeed = TStructureSeed & TEntitiesSeed & TEngineSeed & TMapSeed & TChapterSeed;

// hand-written copy: the client must not import `@story/data` at runtime
export const createMockSeed = (): TMockSeed => ({
    ...createStructureSeed(),
    ...createEntitiesSeed(),
    ...createEngineSeed(),
    ...createMapSeed(),
    ...createChapterSeed(),
});
