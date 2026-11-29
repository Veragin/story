import {
    buildRoutePath,
    ERROR_STATUS,
    routeDef,
    type TApiErrorBody,
    type TRouteBody,
    type TRouteEffect,
    type TRouteName,
    type TRouteParams,
    type TRouteResponse,
} from '@story/protocol';
import { isRecord } from '@story/shared';
import { ApiError } from './ApiError';
import { errorMessage } from './errorMessage';
import { STORY_ID } from '../story';

export type TWriteListeners = {
    onSaved?: (version: string) => void;
    onStoryWrite?: () => void;
};

export const routeEffect = (route: TRouteName): TRouteEffect => {
    const def = routeDef(route);
    return def.method === 'GET' ? 'none' : def.effect;
};

const responseVersion = (response: unknown): string | null =>
    typeof response === 'object' &&
    response !== null &&
    'version' in response &&
    typeof response.version === 'string' &&
    response.version !== ''
        ? response.version
        : null;

export const applyRouteEffect = (route: TRouteName, response: unknown, { onSaved, onStoryWrite }: TWriteListeners) => {
    const effect = routeEffect(route);
    if (effect === 'none') return;
    onStoryWrite?.();
    const version = effect === 'story' ? responseVersion(response) : null;
    if (version !== null) onSaved?.(version);
};

export type TRequestOptions = {
    baseUrl?: string;
    storyId?: string;
    fetch?: typeof fetch;
    onSaved?: (version: string) => void;
    onMutation?: () => () => void;
    onStoryWrite?: () => void;
    onUnauthorized?: (error: ApiError) => Promise<void>;
};

const isApiErrorBody = (value: unknown): value is TApiErrorBody =>
    isRecord(value) &&
    typeof value.error === 'string' &&
    Object.prototype.hasOwnProperty.call(ERROR_STATUS, value.error);

const parseError = async (res: Response): Promise<TApiErrorBody> => {
    try {
        const body: unknown = await res.json();
        if (isApiErrorBody(body)) return body;
    } catch {
        // not JSON (e.g. the proxy's own 502/504 page when the server is down)
    }
    return {
        error: res.status === 404 ? 'not_found' : 'internal',
        message: res.status >= 502 && res.status <= 504 ? 'Story server unreachable' : res.statusText,
    };
};

const endpoint = <R extends TRouteName>(storyId: string, route: R, params: TRouteParams<R>) => ({
    method: routeDef(route).method,
    path: buildRoutePath(storyId, route, params),
});

export const createRequest = ({
    baseUrl = '',
    storyId = STORY_ID,
    fetch: fetchImpl = fetch,
    onSaved,
    onMutation,
    onStoryWrite,
    onUnauthorized,
}: TRequestOptions = {}) => {
    return async <R extends TRouteName>(
        route: R,
        params: TRouteParams<R>,
        body?: TRouteBody<R>
    ): Promise<TRouteResponse<R>> => {
        const { method, path } = endpoint(storyId, route, params);
        const send = async (): Promise<Response> => {
            try {
                return await fetchImpl(baseUrl + path, {
                    method,
                    // on every mutation, bodyless ones included: the server's CSRF check requires it
                    headers: method === 'GET' ? undefined : { 'content-type': 'application/json' },
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
            } catch (e) {
                throw new ApiError(0, { error: 'internal', message: `Network error: ${errorMessage(e)}` }, route);
            }
        };
        const hold = () => (method !== 'GET' && onMutation ? onMutation() : () => {});
        let release = hold();
        try {
            let res = await send();
            if (res.status === 401 && route !== 'login' && onUnauthorized) {
                // events are not held while the password prompt is open
                release();
                await onUnauthorized(new ApiError(res.status, await parseError(res), route));
                release = hold();
                res = await send();
            }
            if (!res.ok) {
                throw new ApiError(res.status, await parseError(res), route);
            }
            const json: unknown = res.status === 204 ? undefined : await res.json();
            applyRouteEffect(route, json, { onSaved, onStoryWrite });
            // the protocol types the response; checking it would need a validator per route
            return json as TRouteResponse<R>;
        } finally {
            release();
        }
    };
};

export type TRequest = ReturnType<typeof createRequest>;
