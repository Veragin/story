import {
    buildPath,
    type TEntityDtoByKind,
    type TEntityKind,
    type TEntityListDto,
    type TRouteBody,
} from '@story/protocol';
import { isStoryImageFile } from '@story/shared';
import { openAiEvents } from './aiEvents';
import type { TCreateEventSource } from './ReconnectingEventSource';
import { createRequest, type TRequestOptions } from '../core/http/request';
import { STORY_ID } from '../core/story';
import type { TVisualizerApi } from './types';

export type THttpApiOptions = TRequestOptions & {
    createEventSource?: TCreateEventSource | null;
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
