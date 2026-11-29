import type { TRouteBody, TRouteName, TRouteParams, TRouteResponse } from '@story/protocol';
import type { TRequest } from './request';

type TBodyRoute = { [R in TRouteName]: TRouteBody<R> extends undefined ? never : R }[TRouteName];
type TBodylessRoute = Exclude<TRouteName, TBodyRoute>;

export const routeCall =
    <R extends TBodylessRoute>(request: TRequest, route: R) =>
    (params: TRouteParams<R>): Promise<TRouteResponse<R>> =>
        request(route, params);

export const routeCallWithBody =
    <R extends TBodyRoute>(request: TRequest, route: R) =>
    (params: TRouteParams<R>, body: TRouteBody<R>): Promise<TRouteResponse<R>> =>
        request(route, params, body);
