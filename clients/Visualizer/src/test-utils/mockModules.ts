import { buildModules, type TModules } from '../app/modules';
import { createMockApi, type TMockApi, type TMockApiOptions } from '../api/mockApi';
import { StoryEvents } from '../core/events/StoryEvents';
import type { EntitiesModule } from '../modules/EntitiesModule/EntitiesModule';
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

export const createMockModules = (options: Omit<TMockApiOptions, 'events'> = {}): TMockModules => {
    const events = new StoryEvents({ createEventSource: undefined });
    const api = createMockApi({ ...options, events });
    return { api, events, modules: buildModules(api.apis, { events, legacy: api }) };
};

export const startMockModules = (options: Omit<TMockApiOptions, 'events'> = {}): TStartedMockModules => {
    const mock = createMockModules(options);
    const { entities, structure } = mock.modules;
    return { ...mock, entities, structure, release: structure.start() };
};
