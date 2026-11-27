import { createHttpApi } from '../api/httpApi';
import type { TMockApi } from '../api/mockApi';
import { auth, HTTP_OPTIONS, request, storyEvents, streamAuth } from '../api/session';
import type { TVisualizerApi } from '../api/types';
import type { StoryEvents } from '../core/events/StoryEvents';
import type { TRequest } from '../core/http/request';
import { createGitApi, type TGitApi } from '../modules/GitModule/gitApi';
import { GitModule } from '../modules/GitModule/GitModule';
import { createStructureApi, type TStructureApi } from '../modules/StructureModule/structureApi';
import { StructureModule } from '../modules/StructureModule/StructureModule';
import { createEntitiesApi, type TEntitiesApi } from '../modules/EntitiesModule/entitiesApi';
import { EntitiesModule } from '../modules/EntitiesModule/EntitiesModule';
import { createAiApi, type TAiApi, type TAiStreamOptions } from '../modules/AiModule/aiApi';
import { AiModule } from '../modules/AiModule/AiModule';
import { PassageIndex } from '../modules/AiModule/PassageIndex';

export type TModuleApis = {
    git: TGitApi;
    structure: TStructureApi;
    entities: TEntitiesApi;
    ai: TAiApi;
};

export type TModules = {
    git: GitModule;
    structure: StructureModule;
    entities: EntitiesModule;
    ai: AiModule;
};

export type TModuleDeps = {
    events?: StoryEvents;
    auth?: { onLogin: (listener: () => void) => () => void };
    // the flat API, for the domains that are not modules yet
    legacy: TVisualizerApi;
};

export const createModuleApis = (request: TRequest, aiStream: TAiStreamOptions = {}): TModuleApis => ({
    git: createGitApi(request),
    structure: createStructureApi(request),
    entities: createEntitiesApi(request),
    ai: createAiApi(request, aiStream),
});

export const buildModules = (apis: TModuleApis, { events, auth, legacy }: TModuleDeps): TModules => {
    const entities = new EntitiesModule({ api: apis.entities, story: legacy, events });
    return {
        git: new GitModule({ api: apis.git, storyAccess: legacy.getStoryAccess, events, auth }),
        structure: new StructureModule({ api: apis.structure, events, entities }),
        entities,
        ai: new AiModule({
            api: apis.ai,
            auth,
            entities,
            passages: new PassageIndex({ story: legacy, events, entities }),
        }),
    };
};

type TBackend = { api: TVisualizerApi; modules: TModules };

let backend: TBackend | null = null;

const backendOn = (api: TVisualizerApi, apis: TModuleApis): TBackend => ({
    api,
    modules: buildModules(apis, { events: storyEvents, auth, legacy: api }),
});

export const legacyBackend = (): TBackend =>
    (backend ??= backendOn(createHttpApi(HTTP_OPTIONS), createModuleApis(request, { streamAuth })));

export const createModules = async (): Promise<TModules> => {
    if (import.meta.env.VITE_VISUALIZER_API === 'mock') {
        const { createMockApi } = await import('../api/mockApi');
        const mock: TMockApi = createMockApi({ events: storyEvents });
        backend = backendOn(mock, mock.apis);
    }
    return legacyBackend().modules;
};
