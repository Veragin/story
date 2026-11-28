import { describe, expect, it, vi } from 'vitest';
import type { TChangeEvent } from '@story/protocol';
import { isRecord } from '@story/shared';
import { ApiError } from '../../core/http/ApiError';
import { createAuthApi } from '../../modules/AuthModule/authApi';
import { createSourceApi } from '../../modules/SourceModule/sourceApi';
import { matchesFilter } from '../../core/events/eventFilter';
import { createChapterApi } from '../../modules/ChapterModule/chapterApi';
import { createRequest, routeEffect } from '../../core/http/request';
import { createMockBackend } from '../mockBackend';
import { StoryEvents } from '../../core/events/StoryEvents';
import { instanceOf } from '../../test-utils/narrow';

type TFakeSource = {
    readyState: number;
    onerror: (() => void) | null;
    close: () => void;
    addEventListener: (type: string, listener: (event: Event) => void) => void;
};

const ev = (e: Partial<TChangeEvent>): TChangeEvent => ({ kind: 'passage', id: 'a-b-c', version: 'v1', ...e });

describe('matchesFilter', () => {
    it('matches by kind, id, wildcard and chapter scope', () => {
        expect(matchesFilter({ kind: '*' }, ev({}))).toBe(true);
        expect(matchesFilter({ kind: 'chapter' }, ev({}))).toBe(false);
        expect(matchesFilter({ kind: 'passage', id: 'a-b-c' }, ev({}))).toBe(true);
        expect(matchesFilter({ kind: 'passage', id: 'x-y-z' }, ev({}))).toBe(false);
        expect(matchesFilter({ kind: 'trigger', id: 't1' }, ev({ kind: 'trigger', id: '*' }))).toBe(true);
        expect(matchesFilter({ kind: 'entity', id: 'items/bow' }, ev({ kind: 'entity', id: 'items/*' }))).toBe(true);
        expect(matchesFilter({ kind: 'entity', id: 'npcs/x' }, ev({ kind: 'entity', id: 'items/*' }))).toBe(false);
        expect(matchesFilter({ kind: 'passage', chapterId: 'a' }, ev({ chapterId: 'b' }))).toBe(false);
    });
});

describe('StoryEvents', () => {
    it('never opens a stream with createEventSource: null (mock mode), even when EventSource exists', () => {
        const EventSourceStub = vi.fn();
        vi.stubGlobal('EventSource', EventSourceStub);
        try {
            const events = new StoryEvents({ createEventSource: null });
            events.subscribe('chapter', () => {});
            expect(EventSourceStub).not.toHaveBeenCalled();
            expect(events.status).toBe('idle');
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('delivers events and drops the echo of an own save once', () => {
        const events = new StoryEvents({ createEventSource: undefined });
        const seen: TChangeEvent[] = [];
        events.subscribe('passage', (e) => seen.push(e));
        events.markSaved('mine');
        events.dispatch(ev({ version: 'mine' }));
        events.dispatch(ev({ version: 'theirs' }));
        events.dispatch(ev({ version: 'mine' }));
        expect(seen.map((e) => e.version)).toEqual(['theirs', 'mine']);
    });

    it('reconnects when the stream closes and signals a resync', () => {
        vi.useFakeTimers();
        const sources: { listeners: Record<string, (e: Event) => void>; source: TFakeSource }[] = [];
        const events = new StoryEvents({
            reconnectMinMs: 100,
            createEventSource: () => {
                const listeners: Record<string, (e: Event) => void> = {};
                const source: TFakeSource = {
                    readyState: 0,
                    onerror: null,
                    close: vi.fn(),
                    addEventListener: (name, l) => {
                        listeners[name] = l;
                    },
                };
                sources.push({ listeners, source });
                return source;
            },
        });
        const resync = vi.fn();
        events.onResync(resync);
        const seen: TChangeEvent[] = [];
        events.subscribe('*', (e) => seen.push(e));

        sources[0].listeners.hello(new Event('hello'));
        sources[0].listeners.change(new MessageEvent('change', { data: JSON.stringify(ev({})) }));
        expect(seen).toHaveLength(1);
        expect(resync).not.toHaveBeenCalled();

        sources[0].source.readyState = 2;
        sources[0].source.onerror?.();
        expect(events.status).toBe('reconnecting');
        vi.advanceTimersByTime(100);
        expect(sources).toHaveLength(2);
        sources[1].listeners.hello(new Event('hello'));
        expect(resync).toHaveBeenCalledTimes(1);
        expect(events.status).toBe('open');
        events.close();
        vi.useRealTimers();
    });
});

describe('StoryEvents after a lost grant', () => {
    it('probes when the browser gives up, and reconnects at once after a login', () => {
        vi.useFakeTimers();
        const sources: TFakeSource[] = [];
        const probe = vi.fn(() => Promise.reject(new Error('401')));
        const logins = new Set<() => void>();
        const login = () => logins.forEach((l) => l());
        const events = new StoryEvents({
            reconnectMinMs: 10_000,
            auth: {
                probe,
                onLogin: (listener) => {
                    logins.add(listener);
                    return () => logins.delete(listener);
                },
            },
            createEventSource: () => {
                const source: TFakeSource = { readyState: 0, onerror: null, close: vi.fn(), addEventListener: vi.fn() };
                sources.push(source);
                return source;
            },
        });
        events.subscribe('*', () => {});
        // the stream is answered 401: the browser closes it
        sources[0].readyState = 2;
        sources[0].onerror?.();
        expect(probe).toHaveBeenCalledTimes(1);
        expect(sources).toHaveLength(1);
        // … the user logs in
        login();
        expect(sources).toHaveLength(2);
        // nothing pending: a no-op
        login();
        expect(sources).toHaveLength(2);
        events.close();
        expect(logins.size).toBe(0);
        vi.useRealTimers();
    });
});

describe('StoryEvents.hold', () => {
    it('holds events until the last release, then filters them against versions marked meanwhile', () => {
        const events = new StoryEvents({ createEventSource: undefined });
        const seen: TChangeEvent[] = [];
        events.subscribe('passage', (e) => seen.push(e));
        const outer = events.hold();
        const inner = events.hold();
        events.dispatch(ev({ version: 'mine' }));
        events.dispatch(ev({ version: 'theirs' }));
        events.markSaved('mine');
        inner();
        inner(); // idempotent
        expect(seen).toEqual([]);
        outer();
        expect(seen.map((e) => e.version)).toEqual(['theirs']);
    });

    it('lets go after holdMaxMs when the release never comes', () => {
        vi.useFakeTimers();
        try {
            const events = new StoryEvents({ createEventSource: undefined, holdMaxMs: 1000 });
            const seen: TChangeEvent[] = [];
            events.subscribe('passage', (e) => seen.push(e));
            events.hold();
            events.dispatch(ev({}));
            vi.advanceTimersByTime(999);
            expect(seen).toEqual([]);
            vi.advanceTimersByTime(1);
            expect(seen).toHaveLength(1);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('two tabs on one story', () => {
    // like the real server, a save's event fans out to every stream before the PUT is answered
    const startServer = () => {
        const streams: ((e: TChangeEvent) => void)[] = [];
        let passage = { id: 'village-thomas-intro', title: 'Intro', version: 'v1' };
        let n = 1;
        const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
            const url = String(input);
            if (init?.method !== 'PUT') return new Response(JSON.stringify(passage), { status: 200 });
            const body: unknown = JSON.parse(String(init.body));
            if (!isRecord(body) || body.version !== passage.version) {
                return new Response(JSON.stringify({ error: 'stale', message: 'stale', current: passage }), {
                    status: 409,
                });
            }
            const title = [body.title, body.text].find((t) => typeof t === 'string') ?? passage.title;
            passage = { ...passage, title, version: `v${++n}` };
            const event: TChangeEvent = {
                kind: 'passage',
                id: passage.id,
                chapterId: 'village',
                version: passage.version,
                op: 'updated',
            };
            streams.forEach((s) => s(event));
            // the response reaches the tab after the event
            await new Promise((r) => setTimeout(r, 0));
            const dto = url.includes('/source/')
                ? { file: 'x.ts', text: passage.title, version: passage.version }
                : passage;
            return new Response(JSON.stringify(dto), { status: 200 });
        });
        const openTab = () => {
            const events = new StoryEvents({
                createEventSource: () => {
                    const listeners: Record<string, (e: Event) => void> = {};
                    streams.push((e) => listeners.change?.(new MessageEvent('change', { data: JSON.stringify(e) })));
                    const source: TFakeSource = {
                        readyState: 1,
                        onerror: null,
                        close: vi.fn(),
                        addEventListener: (name, l) => {
                            listeners[name] = l;
                        },
                    };
                    return source;
                },
            });
            const options = {
                storyId: 'example',
                fetch: fetch,
                onSaved: (version: string) => events.markSaved(version),
                onMutation: () => events.hold(),
            };
            const api = createChapterApi(createRequest(options));
            const source = createSourceApi(createRequest(options));
            const seen: TChangeEvent[] = [];
            events.subscribe({ kind: 'passage', id: 'village-thomas-intro' }, (e) => seen.push(e));
            return { events, api, source, seen };
        };
        return { openTab };
    };

    it("drops a save's echo only in the tab that saved it (own-save filtering is per tab, keyed on version)", async () => {
        const server = startServer();
        const a = server.openTab();
        const b = server.openTab();
        const id = 'village-thomas-intro';

        const loadedByB = await b.api.getPassage({ passageId: id });
        const savedByA = await a.api.updatePassage({ passageId: id }, { version: 'v1', title: 'By A' });
        expect(savedByA.version).toBe('v2');
        // A saved v2: its own echo is dropped, B sees it and would refetch
        expect(a.seen).toEqual([]);
        expect(b.seen.map((e) => e.version)).toEqual(['v2']);

        // B's save from what it had loaded is stale; a failed save marks nothing
        const error = instanceOf(
            await b.api
                .updatePassage({ passageId: id }, { version: loadedByB.version, title: 'By B' })
                .catch((e: unknown) => e),
            ApiError
        );
        expect(error.isStale).toBe(true);
        expect(error.current).toMatchObject({ version: 'v2', title: 'By A' });

        // B saves on top of current: now it is A that sees the event, not B
        await b.api.updatePassage({ passageId: id }, { version: 'v2', title: 'By B' });
        expect(a.seen.map((e) => e.version)).toEqual(['v3']);
        expect(b.seen.map((e) => e.version)).toEqual(['v2']);

        // A marking a version (even the one B just saved) does not touch B's filter
        a.events.markSaved('v9');
        b.events.dispatch({ kind: 'passage', id, version: 'v9', op: 'updated' });
        expect(b.seen.map((e) => e.version)).toEqual(['v2', 'v9']);

        // a source save is not an own save even in the tab that made it: both tabs' forms refetch
        await a.source.updateSource({ owner: 'passage', id }, { version: 'v3', text: 'By source' });
        expect(a.seen.map((e) => e.version)).toEqual(['v3', 'v4']);
        expect(b.seen.map((e) => e.version)).toEqual(['v2', 'v9', 'v4']);

        a.events.close();
        b.events.close();
    });
});

describe('http requests', () => {
    it('builds URLs from the protocol and throws ApiError with the body', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
            const url = String(input);
            if (url === '/api/stories/example/chapters/village' && init?.method === 'PUT') {
                return Promise.resolve(
                    new Response(JSON.stringify({ error: 'stale', current: { version: 'v9' } }), { status: 409 })
                );
            }
            return Promise.resolve(
                new Response(JSON.stringify({ chapterId: 'village', version: 'v2' }), { status: 200 })
            );
        });
        const onSaved = vi.fn();
        const api = createChapterApi(createRequest({ storyId: 'example', fetch: fetch, onSaved }));

        await api.getChapter({ chapterId: 'village' });
        expect(fetch).toHaveBeenLastCalledWith(
            '/api/stories/example/chapters/village',
            expect.objectContaining({ method: 'GET' })
        );
        expect(onSaved).not.toHaveBeenCalled();

        const error = instanceOf(
            await api.updateChapter({ chapterId: 'village' }, { version: 'v1', title: 'x' }).catch((e: unknown) => e),
            ApiError
        );
        expect(error.status).toBe(409);
        expect(error.isStale).toBe(true);
        expect(error.current).toEqual({ version: 'v9' });

        await api.updateChapter({ chapterId: 'a b' }, { version: 'v1', title: 'x' });
        expect(fetch).toHaveBeenLastCalledWith(
            '/api/stories/example/chapters/a%20b',
            expect.objectContaining({ method: 'PUT', headers: { 'content-type': 'application/json' } })
        );
        expect(onSaved).toHaveBeenCalledWith('v2');

        // a source save is not an own save: the pages must see its event
        onSaved.mockClear();
        const source = createSourceApi(createRequest({ storyId: 'example', fetch: fetch, onSaved }));
        await source.updateSource({ owner: 'passage', id: 'village-thomas-intro' }, { version: 'v1', text: '' });
        expect(fetch).toHaveBeenLastCalledWith(
            '/api/stories/example/source/passage/village-thomas-intro',
            expect.objectContaining({ method: 'PUT' })
        );
        expect(onSaved).not.toHaveBeenCalled();
    });

    it.each([
        { effect: 'story', route: 'updateChapter', storyWrite: true, saved: true },
        { effect: 'story-unmarked', route: 'updateSource', storyWrite: true, saved: false },
        { effect: 'none', route: 'gitCommit', storyWrite: false, saved: false },
    ] as const)(
        "follows the route's effect '$effect' ($route): story write $storyWrite, marked saved $saved",
        async ({ effect, route, storyWrite, saved }) => {
            expect(routeEffect(route)).toBe(effect);
            const fetch = vi.fn<typeof globalThis.fetch>(() =>
                Promise.resolve(new Response(JSON.stringify({ version: 'v2' }), { status: 200 }))
            );
            const onSaved = vi.fn();
            const onStoryWrite = vi.fn();
            const request = createRequest({ storyId: 'example', fetch, onSaved, onStoryWrite });
            const calls = {
                updateChapter: () => request('updateChapter', { chapterId: 'village' }, { version: 'v1', title: 'x' }),
                updateSource: () =>
                    request(
                        'updateSource',
                        { owner: 'passage', id: 'village-thomas-intro' },
                        { version: 'v1', text: '' }
                    ),
                gitCommit: () => request('gitCommit', {}, { message: 'm', push: false }),
            };
            await calls[route]();
            expect(onStoryWrite).toHaveBeenCalledTimes(storyWrite ? 1 : 0);
            expect(onSaved.mock.calls).toEqual(saved ? [['v2']] : []);
        }
    );

    it('does not mark an updateSource save as saved, so its echo reaches the open forms', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(() =>
            Promise.resolve(new Response(JSON.stringify({ file: 'f.ts', text: '', version: 'v2' }), { status: 200 }))
        );
        const events = new StoryEvents({ createEventSource: undefined });
        const seen: TChangeEvent[] = [];
        events.subscribe('*', (e) => seen.push(e));
        const source = createSourceApi(
            createRequest({ storyId: 'example', fetch, onSaved: (version) => events.markSaved(version) })
        );

        await source.updateSource({ owner: 'passage', id: 'village-thomas-intro' }, { version: 'v1', text: '' });
        events.dispatch(ev({ id: 'village-thomas-intro', version: 'v2' }));
        expect(seen).toHaveLength(1);
    });

    it('asks for a login on 401 and retries once; fails with the 401 when it is cancelled', async () => {
        let unlocked = false;
        const fetch = vi.fn<typeof globalThis.fetch>((input) =>
            Promise.resolve(
                unlocked || String(input).endsWith('/login')
                    ? new Response(JSON.stringify({ chapterId: 'village', version: 'v1' }), { status: 200 })
                    : new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })
            )
        );
        const onUnauthorized = vi.fn(() => {
            unlocked = true;
            return Promise.resolve();
        });
        const api = createChapterApi(
            createRequest({
                storyId: 'example',
                fetch: fetch,
                onUnauthorized,
            })
        );
        await expect(api.getChapter({ chapterId: 'village' })).resolves.toMatchObject({ chapterId: 'village' });
        expect(onUnauthorized).toHaveBeenCalledTimes(1);
        expect(fetch).toHaveBeenCalledTimes(2);

        unlocked = false;
        const cancelled = createChapterApi(
            createRequest({
                storyId: 'example',
                fetch: fetch,
                onUnauthorized: (e) => Promise.reject(e),
            })
        );
        await expect(cancelled.getChapter({ chapterId: 'village' })).rejects.toMatchObject({ status: 401 });

        // still 401 after the login: no second prompt, the error goes to the caller
        const stubborn = createChapterApi(
            createRequest({
                storyId: 'example',
                fetch: fetch,
                onUnauthorized: () => Promise.resolve(),
            })
        );
        await expect(stubborn.getChapter({ chapterId: 'village' })).rejects.toMatchObject({ status: 401 });
    });

    it('holds events while a mutation is in flight, but not while the password prompt is open', async () => {
        let unlocked = false;
        const fetch = vi.fn<typeof globalThis.fetch>(() =>
            Promise.resolve(
                unlocked
                    ? new Response(JSON.stringify({ chapterId: 'village', version: 'v2' }), { status: 200 })
                    : new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })
            )
        );
        let holds = 0;
        const heldDuringPrompt: number[] = [];
        const api = createChapterApi(
            createRequest({
                storyId: 'example',
                fetch: fetch,
                onMutation: () => {
                    holds++;
                    let done = false;
                    return () => {
                        if (!done) holds--;
                        done = true;
                    };
                },
                onUnauthorized: () => {
                    heldDuringPrompt.push(holds);
                    unlocked = true;
                    return Promise.resolve();
                },
            })
        );
        await api.updateChapter({ chapterId: 'village' }, { version: 'v1', title: 'x' });
        expect(heldDuringPrompt).toEqual([0]);
        expect(holds).toBe(0);
        fetch.mockImplementationOnce(() => Promise.reject(new Error('offline')));
        await expect(api.updateChapter({ chapterId: 'village' }, { version: 'v2', title: 'y' })).rejects.toMatchObject({
            status: 0,
        });
        expect(holds).toBe(0);
    });

    it('reports an unreachable server', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(() =>
            Promise.resolve(new Response('Bad gateway', { status: 502 }))
        );
        const auth = createAuthApi(createRequest({ fetch: fetch }));
        const error = instanceOf(await auth.health({}).catch((e: unknown) => e), ApiError);
        expect(error.status).toBe(502);
        expect(error.body.message).toMatch(/unreachable/);
    });
});

describe('story events over SSE', () => {
    it('turns the story event into a resync', () => {
        const target = new EventTarget();
        const events = new StoryEvents({
            createEventSource: () => Object.assign(target, { readyState: 0, onerror: null, close: () => {} }),
        });
        const resync = vi.fn();
        events.onResync(resync);
        events.subscribe('*', () => {});
        target.dispatchEvent(new MessageEvent('story', { data: JSON.stringify({ type: 'story', reason: 'git' }) }));
        expect(resync).toHaveBeenCalledTimes(1);
    });
});

describe('mock backend', () => {
    it('serves the sample story with versions and edges', async () => {
        const api = createMockBackend();
        const project = await api.apis.story.getProject({});
        expect(project.chapters.map((c) => c.id)).toEqual(['village', 'kingdom', 'wedding']);
        expect(project.chapters.find((c) => c.id === 'wedding')?.name).toBe('Wedding Chapter');
        const { passages, edges } = await api.apis.chapter.listChapterPassages({ chapterId: 'village' });
        expect(passages.map((p) => p.passageId).sort()).toEqual([
            'village-thomas-cool',
            'village-thomas-forest',
            'village-thomas-intro',
        ]);
        expect(edges).toContainEqual({
            from: 'village-thomas-intro',
            to: 'village-thomas-forest',
            kind: 'link',
            conditional: false,
            resolved: true,
        });
        expect(edges.find((e) => e.from === 'village-thomas-cool')?.resolved).toBe(false);
        expect(passages.every((p) => typeof p.version === 'string' && p.version !== '')).toBe(true);
    });

    it('rejects a stale version and accepts the current one', async () => {
        const events = new StoryEvents({ createEventSource: undefined });
        const seen: TChangeEvent[] = [];
        events.subscribe('*', (e) => seen.push(e));
        const api = createMockBackend({ events });
        const chapter = await api.apis.chapter.getChapter({ chapterId: 'village' });

        const stale = instanceOf(
            await api.apis.chapter
                .updateChapter({ chapterId: 'village' }, { version: 'old', title: 'x' })
                .catch((e: unknown) => e),
            ApiError
        );
        expect(stale.isStale).toBe(true);

        const saved = await api.apis.chapter.updateChapter(
            { chapterId: 'village' },
            { version: chapter.version, title: 'Village!' }
        );
        expect(saved.title).toBe('Village!');
        expect(saved.version).not.toBe(chapter.version);
        await new Promise((r) => setTimeout(r, 0));
        expect(seen).toEqual([]); // own save: the echo is ignored

        api.simulateExternalChange('chapter', 'village');
        await new Promise((r) => setTimeout(r, 0));
        expect(seen).toHaveLength(1);
        expect(seen[0]).toMatchObject({ kind: 'chapter', id: 'village' });
    });

    it("follows the routes' effects like the http api: notifies story writes, drops only 'story' echoes", async () => {
        const events = new StoryEvents({ createEventSource: undefined });
        const seen: TChangeEvent[] = [];
        events.subscribe('*', (e) => seen.push(e));
        const writes = vi.fn();
        events.onWrite(writes);
        const api = createMockBackend({ events });
        const tick = () => new Promise((r) => setTimeout(r, 0));

        const chapter = await api.apis.chapter.getChapter({ chapterId: 'village' });
        await api.apis.chapter.updateChapter({ chapterId: 'village' }, { version: chapter.version, title: 'Village!' });
        await tick();
        expect(writes).toHaveBeenCalledTimes(1);
        expect(seen).toEqual([]);

        const source = await api.apis.source.getSource({ owner: 'passage', id: 'village-thomas-intro' });
        await api.apis.source.updateSource(
            { owner: 'passage', id: 'village-thomas-intro' },
            { version: source.version, text: 'x' }
        );
        await tick();
        expect(writes).toHaveBeenCalledTimes(2);
        expect(seen).toMatchObject([{ kind: 'passage', id: 'village-thomas-intro' }]);

        await api.apis.auth.login({ storyId: 'example' }, { password: 'secret' });
        expect(writes).toHaveBeenCalledTimes(2);
    });

    it('returns and updates the doc comment of passages and chapters', async () => {
        const api = createMockBackend();
        const chapter = await api.apis.chapter.getChapter({ chapterId: 'wedding' });
        expect(chapter.docComment).toBe('');
        const savedChapter = await api.apis.chapter.updateChapter(
            { chapterId: 'wedding' },
            {
                version: chapter.version,
                docComment: 'They marry.',
            }
        );
        expect(savedChapter).toMatchObject({ docComment: 'They marry.', description: chapter.description });

        const passage = await api.apis.chapter.getPassage({ passageId: 'village-thomas-forest' });
        expect(passage.docComment).toBe('');
        let saved = await api.apis.chapter.updatePassage(
            { passageId: passage.passageId },
            { version: passage.version, docComment: 'Hunting.' }
        );
        expect(saved.docComment).toBe('Hunting.');
        saved = await api.apis.chapter.updatePassage(
            { passageId: passage.passageId },
            { version: saved.version, title: 'Woods' }
        );
        expect(saved.docComment).toBe('Hunting.');

        const created = await api.apis.chapter.createPassage(
            { chapterId: 'village' },
            { characterId: 'thomas', localId: 'lake', type: 'linear' }
        );
        expect(created.docComment).toBe('');
    });

    it('adds and removes a chapter character, refusing while referenced', async () => {
        const api = createMockBackend();
        let chapter = await api.apis.chapter.addChapterCharacter({ chapterId: 'wedding' }, { characterId: 'thomas' });
        expect(chapter.characters).toEqual([
            { characterId: 'thomas', passageCount: 1, passageIds: ['wedding-thomas-intro'] },
        ]);
        const intro = await api.apis.chapter.getPassage({ passageId: 'kingdom-annie-intro' });
        await api.apis.chapter.updatePassage(
            { passageId: intro.passageId },
            {
                version: intro.version,
                body: [{ links: [{ text: 'go', passageId: 'wedding-thomas-intro' }] }],
            }
        );
        const refused = instanceOf(
            await api.apis.chapter
                .removeChapterCharacter({ chapterId: 'wedding', characterId: 'thomas' }, { version: chapter.version })
                .catch((e: unknown) => e),
            ApiError
        );
        expect(refused.isReferenced).toBe(true);
        expect(refused.references[0].passageId).toBe('kingdom-annie-intro');

        chapter = await api.apis.chapter.getChapter({ chapterId: 'wedding' });
        const current = await api.apis.chapter.getPassage({ passageId: intro.passageId });
        await api.apis.chapter.updatePassage({ passageId: intro.passageId }, { version: current.version, body: [] });
        chapter = await api.apis.chapter.removeChapterCharacter(
            { chapterId: 'wedding', characterId: 'thomas' },
            { version: chapter.version }
        );
        expect(chapter.characters).toEqual([]);
    });

    it('creates a missing JSON store with version ""', async () => {
        const api = createMockBackend();
        const layout = await api.apis.chapter.getChapterLayout({ chapterId: 'village' });
        expect(layout.version).toBe('');
        const saved = await api.apis.chapter.updateChapterLayout(
            { chapterId: 'village' },
            {
                version: '',
                passages: { 'village-thomas-intro': { x: 1, y: 2 } },
            }
        );
        expect(saved.version).not.toBe('');
        const again = instanceOf(
            await api.apis.chapter
                .updateChapterLayout({ chapterId: 'village' }, { version: '', passages: {} })
                .catch((e: unknown) => e),
            ApiError
        );
        expect(again.isStale).toBe(true);
    });
});
