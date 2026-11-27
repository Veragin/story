import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createSourceApi = (request: TRequest) => ({
    getSource: routeCall(request, 'getSource'),
    updateSource: routeCallWithBody(request, 'updateSource'),
});

export type TSourceApi = ReturnType<typeof createSourceApi>;
