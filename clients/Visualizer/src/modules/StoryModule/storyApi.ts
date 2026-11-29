import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createStoryApi = (request: TRequest) => ({
    getStoryInfo: routeCall(request, 'getStoryInfo'),
    updateStoryInfo: routeCallWithBody(request, 'updateStoryInfo'),
    getProject: routeCall(request, 'getProject'),
});

export type TStoryApi = ReturnType<typeof createStoryApi>;
