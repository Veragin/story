import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createChapterApi = (request: TRequest) => ({
    createChapter: routeCallWithBody(request, 'createChapter'),
    getChapter: routeCall(request, 'getChapter'),
    updateChapter: routeCallWithBody(request, 'updateChapter'),
    deleteChapter: routeCallWithBody(request, 'deleteChapter'),
    addChapterCharacter: routeCallWithBody(request, 'addChapterCharacter'),
    removeChapterCharacter: routeCallWithBody(request, 'removeChapterCharacter'),

    listChapterPassages: routeCall(request, 'listChapterPassages'),
    createPassage: routeCallWithBody(request, 'createPassage'),
    getPassage: routeCall(request, 'getPassage'),
    updatePassage: routeCallWithBody(request, 'updatePassage'),
    deletePassage: routeCallWithBody(request, 'deletePassage'),

    createTrigger: routeCallWithBody(request, 'createTrigger'),
    getTrigger: routeCall(request, 'getTrigger'),
    updateTrigger: routeCallWithBody(request, 'updateTrigger'),
    deleteTrigger: routeCallWithBody(request, 'deleteTrigger'),

    getTimelineLayout: routeCall(request, 'getTimelineLayout'),
    updateTimelineLayout: routeCallWithBody(request, 'updateTimelineLayout'),
    getChapterLayout: routeCall(request, 'getChapterLayout'),
    updateChapterLayout: routeCallWithBody(request, 'updateChapterLayout'),
});

export type TChapterApi = ReturnType<typeof createChapterApi>;
