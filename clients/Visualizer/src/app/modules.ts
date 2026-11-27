import type { TStoryAccessDto } from '@story/protocol';
import { createHttpApi } from '../api/httpApi';
import type { TMockApi } from '../api/mockApi';
import { auth, HTTP_OPTIONS, request, storyEvents } from '../api/session';
import type { TVisualizerApi } from '../api/types';
import type { StoryEvents } from '../core/events/StoryEvents';
import type { TRequest } from '../core/http/request';
import { createGitApi, type TGitApi } from '../modules/GitModule/gitApi';
import { GitModule } from '../modules/GitModule/GitModule';

export type TModuleApis = {
    git: TGitApi;
};

export type TModules = {
    git: GitModule;
};

export type TModuleDeps = {
    events?: StoryEvents;
    auth?: { onLogin: (listener: () => void) => () => void };
    storyAccess: () => Promise<TStoryAccessDto>;
};

export const createModuleApis = (request: TRequest): TModuleApis => ({
    git: createGitApi(request),
});

export const buildModules = (apis: TModuleApis, { events, auth, storyAccess }: TModuleDeps): TModules => ({
    git: new GitModule({ api: apis.git, storyAccess, events, auth }),
});

type TBackend = { api: TVisualizerApi; modules: TModules };

let backend: TBackend | null = null;

const backendOn = (api: TVisualizerApi, apis: TModuleApis): TBackend => ({
    api,
    modules: buildModules(apis, { events: storyEvents, auth, storyAccess: api.getStoryAccess }),
});

export const legacyBackend = (): TBackend =>
    (backend ??= backendOn(createHttpApi(HTTP_OPTIONS), createModuleApis(request)));

export const createModules = async (): Promise<TModules> => {
    if (import.meta.env.VITE_VISUALIZER_API === 'mock') {
        const { createMockApi } = await import('../api/mockApi');
        const mock: TMockApi = createMockApi({ events: storyEvents });
        backend = backendOn(mock, mock.apis);
    }
    return legacyBackend().modules;
};
