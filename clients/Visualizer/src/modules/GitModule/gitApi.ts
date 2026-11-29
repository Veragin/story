import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';

export const createGitApi = (request: TRequest) => ({
    getGit: routeCall(request, 'getGit'),
    updateGitConfig: routeCallWithBody(request, 'updateGitConfig'),
    setupGit: routeCallWithBody(request, 'setupGit'),
    deleteGitConfig: routeCallWithBody(request, 'deleteGitConfig'),
    gitFetch: routeCall(request, 'gitFetch'),
    gitCommit: routeCallWithBody(request, 'gitCommit'),
    gitPush: routeCall(request, 'gitPush'),
    gitForcePush: routeCall(request, 'gitForcePush'),
    gitPull: routeCall(request, 'gitPull'),
    gitCheckout: routeCallWithBody(request, 'gitCheckout'),
    gitDiscard: routeCall(request, 'gitDiscard'),
    getGitFile: routeCall(request, 'getGitFile'),
    updateGitFile: routeCallWithBody(request, 'updateGitFile'),
    getGitBranches: routeCall(request, 'getGitBranches'),
    deleteGitBranch: routeCallWithBody(request, 'deleteGitBranch'),
});

export type TGitApi = ReturnType<typeof createGitApi>;
