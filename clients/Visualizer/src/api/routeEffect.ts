import { routeDef, type TRouteEffect, type TRouteName } from '@story/protocol';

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
