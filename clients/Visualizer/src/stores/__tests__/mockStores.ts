import type { TMockApi } from '../../api/mockApi';
import type { EntityStore } from '../EntityStore';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import type { StoryEvents } from '../../core/events/StoryEvents';
import type { TModules } from '../../app/modules';
import { createMockModules } from '../../test-utils/mockModules';

export { settle } from '../../core/mock/mockHelpers';

export type TMockStores = {
    api: TMockApi;
    events: StoryEvents;
    modules: TModules;
    entities: EntityStore;
    structure: StructureModule;
    release: () => void;
};

export const createMockStores = (): TMockStores => {
    const { api, events, modules } = createMockModules();
    return {
        api,
        events,
        modules,
        entities: modules.entities,
        structure: modules.structure,
        release: modules.structure.start(),
    };
};
