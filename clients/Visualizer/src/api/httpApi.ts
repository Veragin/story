import { createRequest, type TRequestOptions } from '../core/http/request';
import type { TVisualizerApi } from './types';

export type THttpApiOptions = TRequestOptions;

export const createHttpApi = (options: THttpApiOptions = {}): TVisualizerApi => {
    const request = createRequest(options);
    return {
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

        getMap: (mapId) => request('getMap', { mapId }),
        updateMap: (mapId, body) => request('updateMap', { mapId }, body),
        deleteMap: (mapId, body) => request('deleteMap', { mapId }, body),

        getTimelineLayout: () => request('getTimelineLayout', {}),
        updateTimelineLayout: (body) => request('updateTimelineLayout', {}, body),
        getChapterLayout: (chapterId) => request('getChapterLayout', { chapterId }),
        updateChapterLayout: (chapterId, body) => request('updateChapterLayout', { chapterId }, body),
    };
};
