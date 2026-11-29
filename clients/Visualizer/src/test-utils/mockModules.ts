import { buildModules, type TModules } from '../app/modules';
import { createMockBackend, type TMockBackend, type TMockBackendOptions } from '../app/mockBackend';
import { StoryEvents } from '../core/events/StoryEvents';
import { AuthModule } from '../modules/AuthModule/AuthModule';
import { ChapterModule } from '../modules/ChapterModule/ChapterModule';
import type { EntitiesModule } from '../modules/EntitiesModule/EntitiesModule';
import type { StoryModule } from '../modules/StoryModule/StoryModule';
import type { StructureModule } from '../modules/StructureModule/StructureModule';

export { settle } from '../core/mock/mockHelpers';

export type TMockModules = {
    api: TMockBackend;
    events: StoryEvents;
    modules: TModules;
};

export type TStartedMockModules = TMockModules & {
    entities: EntitiesModule;
    structure: StructureModule;
    release: () => void;
};

export const createMockAuth = (api: TMockBackend): AuthModule =>
    new AuthModule({ api: api.apis.auth, storyId: 'example' });

// for a store under test that reads only the project, without the whole module set
export const mockProjectReads = (api: TMockBackend): Pick<StoryModule, 'getProject'> => ({
    getProject: () => api.apis.story.getProject({}),
});

// for a store under test that reads chapters, without the whole module set
export const mockChapterModule = (api: TMockBackend, events?: StoryEvents): ChapterModule =>
    new ChapterModule({ api: api.apis.chapter, events });

export const createMockModules = (options: Omit<TMockBackendOptions, 'events'> = {}): TMockModules => {
    const events = new StoryEvents({ createEventSource: undefined });
    const api = createMockBackend({ ...options, events });
    return { api, events, modules: buildModules(api.apis, { auth: createMockAuth(api), events }) };
};

export const startMockModules = (options: Omit<TMockBackendOptions, 'events'> = {}): TStartedMockModules => {
    const mock = createMockModules(options);
    const { entities, structure } = mock.modules;
    return { ...mock, entities, structure, release: structure.start() };
};
