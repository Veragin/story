import type { TChangeEvent, TRouteName, TVersion } from '@story/protocol';
import { applyRouteEffect } from '../http/request';
import { clone, fail } from './mockHelpers';

export type TMockEvents = {
    dispatch(event: TChangeEvent): void;
    markSaved(version: TVersion): void;
    notifyWrite(): void;
    storyChanged(): void;
};

export type TMockContextOptions = {
    events?: TMockEvents;
    latencyMs?: number;
};

export type TMockContext = {
    nextVersion: () => TVersion;
    lastVersion: () => TVersion;
    emit: (event: TChangeEvent) => void;
    onEmit: (listener: (event: TChangeEvent) => void) => void;
    broadcast: (event: TChangeEvent) => void;
    emitStory: () => void;
    delay: () => Promise<void>;
    reply: <T>(fn: () => T) => Promise<T>;
    write: <T>(route: TRouteName, fn: () => T) => Promise<T>;
    checkVersion: (current: { version: TVersion } | undefined, version: TVersion) => void;
};

export type TMockPart<TRoutes, TSeed> = {
    routes: TRoutes;
    load: (seed: TSeed) => void;
};

export const createMockContext = ({ events, latencyMs = 0 }: TMockContextOptions = {}): TMockContext => {
    let counter = 0;
    const emitListeners = new Set<(event: TChangeEvent) => void>();

    const broadcast = (event: TChangeEvent) => {
        if (events) setTimeout(() => events.dispatch(event), 0);
    };

    const delay = async () => {
        if (latencyMs > 0) await new Promise((r) => setTimeout(r, latencyMs));
    };

    // deep copy so callers never alias state
    const reply = async <T>(fn: () => T): Promise<T> => {
        await delay();
        return clone(fn());
    };

    return {
        nextVersion: () => `mock-${++counter}`,
        lastVersion: () => `mock-${counter}`,
        emit: (event) => {
            emitListeners.forEach((listener) => listener(event));
            broadcast(event);
        },
        onEmit: (listener) => {
            emitListeners.add(listener);
        },
        broadcast,
        emitStory: () => {
            if (events) setTimeout(() => events.storyChanged(), 0);
        },
        delay,
        reply,
        write: async (route, fn) => {
            const result = await reply(fn);
            if (events) {
                applyRouteEffect(route, result, {
                    onSaved: (version) => events.markSaved(version),
                    onStoryWrite: () => events.notifyWrite(),
                });
            }
            return result;
        },
        checkVersion: (current, version) => {
            const actual = current?.version ?? '';
            if (actual !== version) fail(409, { error: 'stale', message: 'Changed on disk', current: current ?? null });
        },
    };
};
