import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createEngineApi = (request: TRequest) => ({
    getEngineSection: routeCall(request, 'getEngineSection'),
    updateEngineSection: routeCallWithBody(request, 'updateEngineSection'),
});

export type TEngineApi = ReturnType<typeof createEngineApi>;
