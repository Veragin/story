import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TAiEvent } from '@story/protocol';
import { openAiEvents } from '../aiEvents';
import { createRequest } from '../../../core/http/request';
import { createAiApi } from '../aiApi';

type TStub = EventTarget & { readyState: number; onerror: (() => void) | null; close: () => void; url: string };

const stubs: TStub[] = [];

const createEventSource = (url: string) => {
    const stub: TStub = Object.assign(new EventTarget(), { readyState: 0, onerror: null, close: vi.fn(), url });
    stubs.push(stub);
    // the DOM listener types are invariant in the event type; the other stream tests stub it the same way
    return stub as never;
};

const send = (stub: TStub, data: unknown) =>
    stub.dispatchEvent(new MessageEvent('ai', { data: typeof data === 'string' ? data : JSON.stringify(data) }));

describe('openAiEvents', () => {
    afterEach(() => {
        stubs.length = 0;
        vi.useRealTimers();
    });

    it('delivers valid events, drops malformed ones and reconnects after the browser gives up', () => {
        vi.useFakeTimers();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const seen: TAiEvent[] = [];
        const probe = vi.fn(() => Promise.resolve());
        const connection = openAiEvents({
            url: '/ai/events',
            onEvent: (e) => seen.push(e),
            createEventSource,
            reconnectMinMs: 100,
            auth: { probe },
        });
        send(stubs[0], { type: 'status', status: 'ready' });
        send(stubs[0], { type: 'nope' });
        send(stubs[0], 'not json');
        expect(seen).toEqual([{ type: 'status', status: 'ready' }]);
        expect(error).toHaveBeenCalledTimes(2);

        stubs[0].readyState = 2;
        stubs[0].onerror?.();
        expect(probe).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(100);
        expect(stubs).toHaveLength(2);

        connection.close();
        expect(stubs[1].close).toHaveBeenCalled();
        error.mockRestore();
    });

    it('opens the story-scoped stream over http', () => {
        const api = createAiApi(createRequest({ storyId: 'example' }), { storyId: 'example', createEventSource });
        const connection = api.aiEvents(() => {});
        expect(stubs[0].url).toBe('/api/stories/example/ai/events');
        connection.close();
    });

    it('probes with getAi when the browser gives up, and reconnects at once after a login', () => {
        vi.useFakeTimers();
        const fetch = vi.fn(() => Promise.resolve(new Response('{}', { status: 200 })));
        const logins = new Set<() => void>();
        const api = createAiApi(createRequest({ storyId: 'example', fetch }), {
            storyId: 'example',
            createEventSource,
            streamAuth: (probe) => ({
                probe,
                onLogin: (listener) => {
                    logins.add(listener);
                    return () => logins.delete(listener);
                },
            }),
        });
        const connection = api.aiEvents(() => {});
        stubs[0].readyState = 2;
        stubs[0].onerror?.();
        expect(fetch).toHaveBeenCalledWith('/api/stories/example/ai', expect.objectContaining({ method: 'GET' }));
        logins.forEach((l) => l());
        expect(stubs).toHaveLength(2);
        connection.close();
        expect(logins.size).toBe(0);
    });

    it('opens nothing without EventSource', () => {
        const connection = openAiEvents({ url: '/x', onEvent: () => {}, createEventSource: null });
        expect(stubs).toHaveLength(0);
        connection.close();
    });
});
