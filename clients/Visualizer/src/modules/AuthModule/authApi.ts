import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createAuthApi = (request: TRequest) => ({
    health: routeCall(request, 'health'),
    listStories: routeCall(request, 'listStories'),
    login: routeCallWithBody(request, 'login'),
    logout: routeCall(request, 'logout'),
    requestPasswordReset: routeCallWithBody(request, 'requestPasswordReset'),
    getStoryAccess: routeCall(request, 'getStoryAccess'),
});

export type TAuthApi = ReturnType<typeof createAuthApi>;
