import { buildModules, type TModules } from '../app/modules';
import { createMockApi, type TMockApi, type TMockApiOptions } from '../api/mockApi';
import { StoryEvents } from '../core/events/StoryEvents';

export type TMockModules = {
    api: TMockApi;
    events: StoryEvents;
    modules: TModules;
};

export const createMockModules = (options: Omit<TMockApiOptions, 'events'> = {}): TMockModules => {
    const events = new StoryEvents({ createEventSource: undefined });
    const api = createMockApi({ ...options, events });
    return { api, events, modules: buildModules(api.apis, { events, storyAccess: api.getStoryAccess }) };
};
