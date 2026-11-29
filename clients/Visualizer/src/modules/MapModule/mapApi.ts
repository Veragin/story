import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createMapApi = (request: TRequest) => ({
    getMap: routeCall(request, 'getMap'),
    updateMap: routeCallWithBody(request, 'updateMap'),
    deleteMap: routeCallWithBody(request, 'deleteMap'),
});

export type TMapApi = ReturnType<typeof createMapApi>;
