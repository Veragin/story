import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createStructureApi = (request: TRequest) => ({
    getStructure: routeCall(request, 'getStructure'),
    createType: routeCallWithBody(request, 'createType'),
    updateType: routeCallWithBody(request, 'updateType'),
    deleteType: routeCallWithBody(request, 'deleteType'),
    createLiteral: routeCallWithBody(request, 'createLiteral'),
    updateLiteral: routeCallWithBody(request, 'updateLiteral'),
    addLiteralValue: routeCallWithBody(request, 'addLiteralValue'),
    deleteLiteral: routeCallWithBody(request, 'deleteLiteral'),
});

export type TStructureApi = ReturnType<typeof createStructureApi>;
