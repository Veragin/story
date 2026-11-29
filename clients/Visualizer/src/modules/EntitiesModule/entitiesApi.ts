import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createEntitiesApi = (request: TRequest) => ({
    listEntities: routeCall(request, 'listEntities'),
    createEntity: routeCallWithBody(request, 'createEntity'),
    getEntity: routeCall(request, 'getEntity'),
    updateEntity: routeCallWithBody(request, 'updateEntity'),
    deleteEntity: routeCallWithBody(request, 'deleteEntity'),
    getEntityReferences: routeCall(request, 'getEntityReferences'),

    listCatalogEntries: routeCall(request, 'listCatalogEntries'),
    createCatalogEntry: routeCallWithBody(request, 'createCatalogEntry'),
    getCatalogEntry: routeCall(request, 'getCatalogEntry'),
    updateCatalogEntry: routeCallWithBody(request, 'updateCatalogEntry'),
    deleteCatalogEntry: routeCallWithBody(request, 'deleteCatalogEntry'),
    getCatalogEntryReferences: routeCall(request, 'getCatalogEntryReferences'),
});

export type TEntitiesApi = ReturnType<typeof createEntitiesApi>;
