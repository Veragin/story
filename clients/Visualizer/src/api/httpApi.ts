import {
    buildGlobalPath,
    buildPath,
    GLOBAL_ROUTES,
    STORY_ROUTES,
    type TApiErrorBody,
    type TEntityDtoByKind,
    type TEntityKind,
    type TEntityListDto,
    type TGlobalRouteName,
    type TRouteBody,
    type TRouteName,
    type TRouteParams,
    type TRouteResponse,
    type TStoryRouteName,
} from '@story/protocol';
import { isStoryImageFile } from '@story/shared';
import { openAiEvents } from './aiEvents';
import { ApiError } from './ApiError';
import { errorMessage } from './errorMessage';
import type { TCreateEventSource } from './ReconnectingEventSource';
import { STORY_ID } from '../core/story';
import type { TVisualizerApi } from './types';

export type THttpApiOptions = {
    baseUrl?: string;
    storyId?: string;
    fetch?: typeof fetch;
    onSaved?: (version: string) => void;
    onMutation?: () => () => void;
    onStoryWrite?: () => void;
    onUnauthorized?: (error: ApiError) => Promise<void>;
    createEventSource?: TCreateEventSource | null;
};

// a source save rewrites whole files behind the forms' back, so its echo must reach the pages
const NOT_MARKED_SAVED: readonly TRouteName[] = ['updateSource'];

const NOT_STORY_WRITES: readonly TRouteName[] = [
    'login',
    'logout',
    'requestPasswordReset',
    'updateGitConfig',
    'setupGit',
    'deleteGitConfig',
    'gitFetch',
    'gitCommit',
    'gitPush',
    'gitForcePush',
    'gitPull',
    'gitCheckout',
    'gitDiscard',
    'deleteGitBranch',
    'sendAiMessage',
    'interruptAi',
    'resumeAi',
    'clearAi',
];

const parseError = async (res: Response): Promise<TApiErrorBody> => {
    try {
        const body = (await res.json()) as Partial<TApiErrorBody>;
        if (typeof body?.error === 'string') return body as TApiErrorBody;
    } catch {
        // not JSON (e.g. the proxy's own 502/504 page when the server is down)
    }
    return {
        error: res.status === 404 ? 'not_found' : 'internal',
        message: res.status >= 502 && res.status <= 504 ? 'Story server unreachable' : res.statusText,
    };
};

const isGlobalRoute = (route: TRouteName): route is TGlobalRouteName =>
    Object.prototype.hasOwnProperty.call(GLOBAL_ROUTES, route);

const endpoint = <R extends TRouteName>(storyId: string, route: R, params: TRouteParams<R>) =>
    isGlobalRoute(route)
        ? { method: GLOBAL_ROUTES[route].method, path: buildGlobalPath(route, params as TRouteParams<typeof route>) }
        : {
              method: STORY_ROUTES[route as TStoryRouteName].method,
              path: buildPath(storyId, route as TStoryRouteName, params as TRouteParams<TStoryRouteName>),
          };

export const createRequest = ({
    baseUrl = '',
    storyId = STORY_ID,
    fetch: fetchImpl = fetch,
    onSaved,
    onMutation,
    onStoryWrite,
    onUnauthorized,
}: THttpApiOptions = {}) => {
    return async <R extends TRouteName>(
        route: R,
        params: TRouteParams<R>,
        body?: TRouteBody<R>
    ): Promise<TRouteResponse<R>> => {
        const { method, path } = endpoint(storyId, route, params);
        const send = async (): Promise<Response> => {
            try {
                return await fetchImpl(baseUrl + path, {
                    method,
                    // on every mutation, bodyless ones included: the server's CSRF check requires it
                    headers: method === 'GET' ? undefined : { 'content-type': 'application/json' },
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
            } catch (e) {
                throw new ApiError(0, { error: 'internal', message: `Network error: ${errorMessage(e)}` }, route);
            }
        };
        const hold = () => (method !== 'GET' && onMutation ? onMutation() : () => {});
        let release = hold();
        try {
            let res = await send();
            if (res.status === 401 && route !== 'login' && onUnauthorized) {
                // events are not held while the password prompt is open
                release();
                await onUnauthorized(new ApiError(res.status, await parseError(res), route));
                release = hold();
                res = await send();
            }
            if (!res.ok) {
                throw new ApiError(res.status, await parseError(res), route);
            }
            if (method !== 'GET' && !NOT_STORY_WRITES.includes(route)) onStoryWrite?.();
            if (res.status === 204) return undefined as TRouteResponse<R>;
            const json = (await res.json()) as TRouteResponse<R>;
            if (method !== 'GET' && onSaved && !NOT_MARKED_SAVED.includes(route)) {
                const version = (json as { version?: unknown } | null)?.version;
                if (typeof version === 'string' && version !== '') onSaved(version);
            }
            return json;
        } finally {
            release();
        }
    };
};

export const createHttpApi = (options: THttpApiOptions = {}): TVisualizerApi => {
    const request = createRequest(options);
    // an `EventSource` can't see a 401, so probe with a plain request to trigger the login prompt
    const probeAi = async () => {
        try {
            await request('getAi', {});
        } catch {
            // the probe only exists for its 401 side effect
        }
    };
    return {
        health: () => request('health', {}),
        login: (password) => request('login', { storyId: options.storyId ?? STORY_ID }, { password }),
        getStoryInfo: () => request('getStoryInfo', {}),
        updateStoryInfo: (body) => request('updateStoryInfo', {}, body),
        requestPasswordReset: (email) =>
            request('requestPasswordReset', { storyId: options.storyId ?? STORY_ID }, { email }),
        getStoryAccess: () => request('getStoryAccess', { storyId: options.storyId ?? STORY_ID }),
        getProject: () => request('getProject', {}),

        createChapter: (body) => request('createChapter', {}, body),
        getChapter: (chapterId) => request('getChapter', { chapterId }),
        updateChapter: (chapterId, body) => request('updateChapter', { chapterId }, body),
        deleteChapter: (chapterId, body) => request('deleteChapter', { chapterId }, body),
        addChapterCharacter: (chapterId, body) => request('addChapterCharacter', { chapterId }, body),
        removeChapterCharacter: (chapterId, characterId, body) =>
            request('removeChapterCharacter', { chapterId, characterId }, body),

        listChapterPassages: (chapterId) => request('listChapterPassages', { chapterId }),
        createPassage: (chapterId, body) => request('createPassage', { chapterId }, body),
        getPassage: (passageId) => request('getPassage', { passageId }),
        updatePassage: (passageId, body) => request('updatePassage', { passageId }, body),
        deletePassage: (passageId, body) => request('deletePassage', { passageId }, body),

        createTrigger: (chapterId, body) => request('createTrigger', { chapterId }, body),
        getTrigger: (triggerId) => request('getTrigger', { triggerId }),
        updateTrigger: (triggerId, body) => request('updateTrigger', { triggerId }, body),
        deleteTrigger: (triggerId, body) => request('deleteTrigger', { triggerId }, body),

        listEntities: async <K extends TEntityKind>(kind: K) =>
            (await request('listEntities', { kind })) as TEntityListDto<K>,
        createEntity: async <K extends TEntityKind>(kind: K, body: TRouteBody<'createEntity'>) =>
            (await request('createEntity', { kind }, body)) as TEntityDtoByKind[K],
        getEntity: async <K extends TEntityKind>(kind: K, id: string) =>
            (await request('getEntity', { kind, id })) as TEntityDtoByKind[K],
        updateEntity: async <K extends TEntityKind>(kind: K, id: string, body: TRouteBody<'updateEntity'>) =>
            (await request('updateEntity', { kind, id }, body)) as TEntityDtoByKind[K],
        deleteEntity: (kind, id, body) => request('deleteEntity', { kind, id }, body),
        getEntityReferences: (kind, id) => request('getEntityReferences', { kind, id }),

        getStructure: () => request('getStructure', {}),
        createType: (body) => request('createType', {}, body),
        updateType: (name, body) => request('updateType', { name }, body),
        deleteType: (name, body) => request('deleteType', { name }, body),
        createLiteral: (body) => request('createLiteral', {}, body),
        updateLiteral: (name, body) => request('updateLiteral', { name }, body),
        addLiteralValue: (name, body) => request('addLiteralValue', { name }, body),
        deleteLiteral: (name, body) => request('deleteLiteral', { name }, body),

        listCatalogEntries: (name) => request('listCatalogEntries', { name }),
        createCatalogEntry: (name, body) => request('createCatalogEntry', { name }, body),
        getCatalogEntry: (name, id) => request('getCatalogEntry', { name, id }),
        updateCatalogEntry: (name, id, body) => request('updateCatalogEntry', { name, id }, body),
        deleteCatalogEntry: (name, id, body) => request('deleteCatalogEntry', { name, id }, body),
        getCatalogEntryReferences: (name, id) => request('getCatalogEntryReferences', { name, id }),

        getSource: (owner, id) => request('getSource', { owner, id }),
        updateSource: (owner, id, body) => request('updateSource', { owner, id }, body),

        getEngineSection: (section) => request('getEngineSection', { section }),
        updateEngineSection: (section, body) => request('updateEngineSection', { section }, body),

        getImage: (owner, id) => request('getImage', { owner, id }),
        uploadImage: (owner, id, body) => request('uploadImage', { owner, id }, body),
        deleteImage: (owner, id, body) => request('deleteImage', { owner, id }, body),
        generateImage: (owner, id, body) => request('generateImage', { owner, id }, body),
        listImageFiles: async () =>
            (await request('getPlayManifest', {})).files.filter(isStoryImageFile).map((file) => ({
                file,
                url: (options.baseUrl ?? '') + buildPath(options.storyId ?? STORY_ID, 'getPlayFile', { file }),
            })),

        getMap: (mapId) => request('getMap', { mapId }),
        updateMap: (mapId, body) => request('updateMap', { mapId }, body),
        deleteMap: (mapId, body) => request('deleteMap', { mapId }, body),

        getTimelineLayout: () => request('getTimelineLayout', {}),
        updateTimelineLayout: (body) => request('updateTimelineLayout', {}, body),
        getChapterLayout: (chapterId) => request('getChapterLayout', { chapterId }),
        updateChapterLayout: (chapterId, body) => request('updateChapterLayout', { chapterId }, body),

        getGit: () => request('getGit', {}),
        updateGitConfig: (body) => request('updateGitConfig', {}, body),
        setupGit: (body) => request('setupGit', {}, body),
        deleteGitConfig: (body) => request('deleteGitConfig', {}, body),
        gitFetch: () => request('gitFetch', {}),
        gitCommit: (body) => request('gitCommit', {}, body),
        gitPush: () => request('gitPush', {}),
        gitForcePush: () => request('gitForcePush', {}),
        gitPull: () => request('gitPull', {}),
        gitCheckout: (body) => request('gitCheckout', {}, body),
        gitDiscard: () => request('gitDiscard', {}),
        getGitBranches: () => request('getGitBranches', {}),
        deleteGitBranch: (body) => request('deleteGitBranch', {}, body),

        getAi: () => request('getAi', {}),
        aiEvents: (onEvent) =>
            openAiEvents({
                url: (options.baseUrl ?? '') + buildPath(options.storyId ?? STORY_ID, 'aiEvents', {}),
                onEvent,
                createEventSource: options.createEventSource,
                onGiveUp: () => void probeAi(),
            }),
        sendAiMessage: (body) => request('sendAiMessage', {}, body),
        interruptAi: () => request('interruptAi', {}),
        listAiSessions: () => request('listAiSessions', {}),
        resumeAi: (body) => request('resumeAi', {}, body),
        clearAi: () => request('clearAi', {}),
    };
};
