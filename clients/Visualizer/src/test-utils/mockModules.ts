import { buildModules, type TModules } from '../app/modules';
import { createMockApi, type TMockApi, type TMockApiOptions } from '../api/mockApi';
import { StoryEvents } from '../core/events/StoryEvents';
import { AuthModule } from '../modules/AuthModule/AuthModule';
import type { EntitiesModule } from '../modules/EntitiesModule/EntitiesModule';
import type { StoryModule } from '../modules/StoryModule/StoryModule';
import type { StructureModule } from '../modules/StructureModule/StructureModule';

export { settle } from '../core/mock/mockHelpers';

export type TMockModules = {
    api: TMockApi;
    events: StoryEvents;
    modules: TModules;
};

export type TStartedMockModules = TMockModules & {
    entities: EntitiesModule;
    structure: StructureModule;
    release: () => void;
};

export const createMockAuth = (api: TMockApi): AuthModule => new AuthModule({ api: api.apis.auth, storyId: 'example' });

// for a store under test that reads only the project, without the whole module set
export const mockProjectReads = (api: TMockApi): Pick<StoryModule, 'getProject'> => ({
    getProject: () => api.apis.story.getProject({}),
});

export const createMockModules = (options: Omit<TMockApiOptions, 'events'> = {}): TMockModules => {
    const events = new StoryEvents({ createEventSource: undefined });
    const api = createMockApi({ ...options, events });
    return { api, events, modules: buildModules(api.apis, { auth: createMockAuth(api), events, legacy: api }) };
};

export const startMockModules = (options: Omit<TMockApiOptions, 'events'> = {}): TStartedMockModules => {
    const mock = createMockModules(options);
    const { entities, structure } = mock.modules;
    return { ...mock, entities, structure, release: structure.start() };
};
