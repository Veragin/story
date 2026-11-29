// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaveGuard, type TAskLeave } from '../LeaveGuard';
import type { TLeaveChoice } from '../LeaveDialog';
import { Router, type TRoute } from '../router';
import { MemoryHistory } from './MemoryHistory';

const ANNIE = '#/entities/characters/annie';
const THOMAS = '#/entities/characters/thomas';
const MAP = '#/map';
const TIMELINE = '#/timeline';

const settle = async () => {
    for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

type TDraft = { dirty: boolean; saves: boolean };

const setup = (hash = ANNIE) => {
    const history = new MemoryHistory(hash);
    const answers: TLeaveChoice[] = [];
    const ask = vi.fn<TAskLeave>(() => Promise.resolve(answers.shift() ?? 'stay'));
    const guard = new LeaveGuard({ ask, target: window });
    const router = new Router({ history, guard });
    const draft: TDraft = { dirty: false, saves: true };
    const save = vi.fn(() => {
        if (draft.saves) draft.dirty = false;
        return Promise.resolve(draft.saves);
    });
    const discard = vi.fn(() => {
        draft.dirty = false;
    });
    const unregister = guard.register({
        label: 'Annie',
        isDirty: () => draft.dirty,
        save,
        discard,
        keeps: (route: TRoute) => route.page === 'entities' && route.kind === 'characters' && route.id === 'annie',
    });
    router.start();
    return { history, guard, router, ask, answers, draft, save, discard, unregister };
};

const go = (router: Router, hash: string) => {
    const route = new Map<string, TRoute>([
        [ANNIE, { page: 'entities', kind: 'characters', id: 'annie' }],
        [THOMAS, { page: 'entities', kind: 'characters', id: 'thomas' }],
        [MAP, { page: 'map' }],
        [TIMELINE, { page: 'timeline' }],
    ]).get(hash);
    if (!route) throw new Error(`No route for ${hash}`);
    router.navigate(route);
};

// whether the router took the click; the browser's own navigation is stopped either way, jsdom can't do it
const clickLink = (href: string, init: MouseEventInit = {}, attributes: Record<string, string> = {}) => {
    const link = document.createElement('a');
    link.href = href;
    Object.entries(attributes).forEach(([name, value]) => link.setAttribute(name, value));
    const label = document.createElement('span');
    link.append(label);
    document.body.append(link);
    let taken = false;
    const settleClick = (event: Event) => {
        taken = event.defaultPrevented;
        event.preventDefault();
    };
    window.addEventListener('click', settleClick);
    label.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
    window.removeEventListener('click', settleClick);
    link.remove();
    return taken;
};

describe('LeaveGuard with the router', () => {
    let current: ReturnType<typeof setup> | null = null;
    const start = (hash?: string) => (current = setup(hash));

    beforeEach(() => sessionStorage.clear());
    afterEach(() => {
        current?.router.stop();
        current?.unregister();
        current = null;
    });

    describe('router.navigate', () => {
        it('goes on without a prompt while nothing is dirty', () => {
            const { router, history, ask } = start();
            go(router, MAP);
            expect(router.route).toEqual({ page: 'map' });
            expect(history.hashes).toEqual([ANNIE, MAP]);
            expect(history.entries.map((entry) => entry.index)).toEqual([0, 1]);
            expect(ask).not.toHaveBeenCalled();
        });

        it('stays on Stay', async () => {
            const { router, history, ask, draft, answers } = start();
            draft.dirty = true;
            answers.push('stay');
            go(router, MAP);
            await settle();
            expect(ask).toHaveBeenCalledWith('Annie');
            expect(router.route).toEqual({ page: 'entities', kind: 'characters', id: 'annie' });
            expect(history.hashes).toEqual([ANNIE]);
            expect(draft.dirty).toBe(true);
        });

        it('discards the draft and goes on Discard', async () => {
            const { router, history, draft, answers, discard, save } = start();
            draft.dirty = true;
            answers.push('discard');
            go(router, MAP);
            await settle();
            expect(discard).toHaveBeenCalledTimes(1);
            expect(save).not.toHaveBeenCalled();
            expect(router.route).toEqual({ page: 'map' });
            expect(history.hashes).toEqual([ANNIE, MAP]);
        });

        it('saves and goes on Save', async () => {
            const { router, draft, answers, save, discard } = start();
            draft.dirty = true;
            answers.push('save');
            go(router, MAP);
            await settle();
            expect(save).toHaveBeenCalledTimes(1);
            expect(discard).not.toHaveBeenCalled();
            expect(router.route).toEqual({ page: 'map' });
        });

        it('stays with the draft when the save fails', async () => {
            const { router, history, draft, answers, save, ask } = start();
            draft.dirty = true;
            draft.saves = false;
            answers.push('save');
            go(router, MAP);
            await settle();
            expect(save).toHaveBeenCalledTimes(1);
            expect(ask).toHaveBeenCalledTimes(1);
            expect(router.route.page).toBe('entities');
            expect(history.hashes).toEqual([ANNIE]);
            expect(draft.dirty).toBe(true);
        });

        it('does not ask for a route that keeps the draft', () => {
            const { router, ask, draft } = start(TIMELINE);
            draft.dirty = true;
            go(router, ANNIE);
            expect(ask).not.toHaveBeenCalled();
            expect(router.route).toEqual({ page: 'entities', kind: 'characters', id: 'annie' });
        });

        it('asks when switching to another entity on the same page', async () => {
            const { router, draft, ask } = start();
            draft.dirty = true;
            go(router, THOMAS);
            await settle();
            expect(ask).toHaveBeenCalledTimes(1);
            expect(router.route).toEqual({ page: 'entities', kind: 'characters', id: 'annie' });
        });

        it('asks for every dirty draft, and stops at the first Stay', async () => {
            const { router, guard, draft, answers, ask } = start();
            const other = { dirty: true };
            const unregister = guard.register({
                label: 'Map',
                isDirty: () => other.dirty,
                save: () => Promise.resolve(true),
                discard: () => {
                    other.dirty = false;
                },
            });
            draft.dirty = true;
            answers.push('discard', 'stay');
            go(router, MAP);
            await settle();
            expect(ask.mock.calls.map(([label]) => label)).toEqual(['Annie', 'Map']);
            expect(router.route.page).toBe('entities');
            unregister();
        });

        it('does not ask after the source unregistered', () => {
            const { router, draft, ask, unregister } = start();
            draft.dirty = true;
            unregister();
            go(router, MAP);
            expect(ask).not.toHaveBeenCalled();
            expect(router.route).toEqual({ page: 'map' });
        });

        it('replaces the entry on a replace navigation', () => {
            const { router, history } = start('#/entities');
            router.navigate({ page: 'entities', kind: 'characters', id: 'annie' }, { replace: true });
            expect(history.hashes).toEqual([ANNIE]);
            expect(history.index).toBe(0);
        });
    });

    describe('link clicks', () => {
        it('takes a same-document # link through navigate', () => {
            const { router, history } = start();
            expect(clickLink(MAP)).toBe(true);
            expect(router.route).toEqual({ page: 'map' });
            expect(history.hashes).toEqual([ANNIE, MAP]);
        });

        it('asks before following a link from a dirty draft', async () => {
            const { router, draft, answers, ask } = start();
            draft.dirty = true;
            answers.push('stay');
            expect(clickLink(MAP)).toBe(true);
            await settle();
            expect(ask).toHaveBeenCalledTimes(1);
            expect(router.route.page).toBe('entities');
        });

        it.each<[string, MouseEventInit, Record<string, string>]>([
            ['ctrl', { ctrlKey: true }, {}],
            ['meta', { metaKey: true }, {}],
            ['shift', { shiftKey: true }, {}],
            ['alt', { altKey: true }, {}],
            ['middle button', { button: 1 }, {}],
            ['target=_blank', {}, { target: '_blank' }],
            ['download', {}, { download: '' }],
        ])('leaves a %s click to the browser', (_name, init, attributes) => {
            const { router, draft, ask } = start();
            draft.dirty = true;
            expect(clickLink(MAP, init, attributes)).toBe(false);
            expect(ask).not.toHaveBeenCalled();
            expect(router.route.page).toBe('entities');
        });

        it('leaves links to other documents and unknown hashes to the browser', () => {
            const { router } = start();
            expect(clickLink('https://example.com/#/map')).toBe(false);
            expect(clickLink('/player#/map')).toBe(false);
            expect(clickLink('#nowhere')).toBe(false);
            expect(router.route.page).toBe('entities');
        });

        it('leaves a click another handler already took', () => {
            const { router, history } = start();
            const link = document.createElement('a');
            link.href = MAP;
            link.addEventListener('click', (event) => event.preventDefault());
            document.body.append(link);
            link.click();
            link.remove();
            expect(router.route.page).toBe('entities');
            expect(history.hashes).toEqual([ANNIE]);
        });
    });

    describe('back and forward', () => {
        const visit = (router: Router, ...hashes: string[]) => hashes.forEach((hash) => go(router, hash));

        it('follows Back without a prompt while nothing is dirty', async () => {
            const { router, history, ask } = start(MAP);
            visit(router, ANNIE);
            history.back();
            await settle();
            expect(router.route).toEqual({ page: 'map' });
            expect(ask).not.toHaveBeenCalled();
        });

        it('undoes Back, asks, and stays on Stay with the history intact', async () => {
            const { router, history, draft, answers, ask } = start(TIMELINE);
            visit(router, MAP, ANNIE);
            draft.dirty = true;
            answers.push('stay');
            history.back();
            await settle();
            expect(ask).toHaveBeenCalledTimes(1);
            expect(router.route).toEqual({ page: 'entities', kind: 'characters', id: 'annie' });
            expect(history.hash).toBe(ANNIE);
            expect(history.hashes).toEqual([TIMELINE, MAP, ANNIE]);

            draft.dirty = false;
            history.back();
            await settle();
            expect(router.route).toEqual({ page: 'map' });
            history.back();
            await settle();
            expect(router.route).toEqual({ page: 'timeline' });
            expect(ask).toHaveBeenCalledTimes(1);
        });

        it('steps Back on Discard', async () => {
            const { router, history, draft, answers, discard } = start(TIMELINE);
            visit(router, MAP, ANNIE);
            draft.dirty = true;
            answers.push('discard');
            history.back();
            await settle();
            expect(discard).toHaveBeenCalledTimes(1);
            expect(router.route).toEqual({ page: 'map' });
            expect(history.hash).toBe(MAP);
            history.back();
            await settle();
            expect(router.route).toEqual({ page: 'timeline' });
            history.forward();
            history.forward();
            await settle();
            expect(router.route).toEqual({ page: 'entities', kind: 'characters', id: 'annie' });
        });

        it('steps Forward on Save', async () => {
            const { router, history, draft, answers, save } = start(TIMELINE);
            visit(router, ANNIE, MAP);
            history.back();
            await settle();
            expect(router.route.page).toBe('entities');
            draft.dirty = true;
            answers.push('save');
            history.forward();
            await settle();
            expect(save).toHaveBeenCalledTimes(1);
            expect(router.route).toEqual({ page: 'map' });
            expect(history.hash).toBe(MAP);
        });

        it('asks on Forward and stays on a failed save', async () => {
            const { router, history, draft, answers } = start(ANNIE);
            visit(router, MAP);
            history.back();
            await settle();
            expect(router.route.page).toBe('entities');
            draft.dirty = true;
            draft.saves = false;
            answers.push('save');
            history.forward();
            await settle();
            expect(router.route.page).toBe('entities');
            expect(history.hash).toBe(ANNIE);
            expect(history.hashes).toEqual([ANNIE, MAP]);

            draft.saves = true;
            answers.push('save');
            history.forward();
            await settle();
            expect(router.route).toEqual({ page: 'map' });
        });

        it('undoes a jump of several entries in one step', async () => {
            const { router, history, draft, answers, ask } = start(TIMELINE);
            visit(router, MAP, ANNIE);
            draft.dirty = true;
            answers.push('stay', 'discard');
            history.go(-2);
            await settle();
            expect(ask).toHaveBeenCalledTimes(1);
            expect(history.hash).toBe(ANNIE);
            history.go(-2);
            await settle();
            expect(router.route).toEqual({ page: 'timeline' });
            expect(history.position).toBe(0);
        });

        it('does not ask for a step that keeps the draft', async () => {
            const { router, history, draft, ask } = start(ANNIE);
            visit(router, MAP);
            draft.dirty = true;
            history.back();
            await settle();
            expect(ask).not.toHaveBeenCalled();
            expect(router.route.page).toBe('entities');
        });

        it('asks for an address the user typed, and goes back to the entry on Stay', async () => {
            const { router, history, draft, answers, ask } = start(MAP);
            visit(router, ANNIE);
            draft.dirty = true;
            answers.push('stay');
            history.type(TIMELINE);
            await settle();
            expect(ask).toHaveBeenCalledTimes(1);
            expect(router.route.page).toBe('entities');
            expect(history.hash).toBe(ANNIE);
            history.back();
            draft.dirty = false;
            await settle();
            expect(router.route).toEqual({ page: 'map' });
        });

        it('undoes a second step taken while the prompt is open', async () => {
            const { router, history, draft, ask } = start(TIMELINE);
            visit(router, MAP, ANNIE);
            draft.dirty = true;
            let answer: (choice: TLeaveChoice) => void = () => undefined;
            ask.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
            history.back();
            await settle();
            expect(ask).toHaveBeenCalledTimes(1);
            history.back();
            await settle();
            expect(history.hash).toBe(ANNIE);
            answer('discard');
            await settle();
            expect(router.route).toEqual({ page: 'map' });
            expect(history.hash).toBe(MAP);
        });
    });

    describe('beforeunload', () => {
        const unload = () => {
            const event = new Event('beforeunload', { cancelable: true });
            window.dispatchEvent(event);
            return event.defaultPrevented;
        };

        it('asks the browser to confirm only while a draft is dirty', () => {
            const { draft } = start();
            expect(unload()).toBe(false);
            draft.dirty = true;
            expect(unload()).toBe(true);
        });

        it('saves an autosaving source and asks to confirm', () => {
            const { guard } = start();
            const save = vi.fn(() => Promise.resolve(true));
            const unregister = guard.register({ label: 'Map', isDirty: () => true, save, autosaves: true });
            expect(unload()).toBe(true);
            expect(save).toHaveBeenCalledTimes(1);
            unregister();
            expect(unload()).toBe(false);
        });

        it('never prompts in the app for an autosaving source', () => {
            const { guard, router, ask } = start();
            const unregister = guard.register({
                label: 'Map',
                isDirty: () => true,
                save: () => Promise.resolve(true),
                autosaves: true,
            });
            go(router, MAP);
            expect(ask).not.toHaveBeenCalled();
            expect(router.route).toEqual({ page: 'map' });
            unregister();
        });

        it('stops listening when the last source unregisters', () => {
            const { draft, unregister } = start();
            draft.dirty = true;
            unregister();
            expect(unload()).toBe(false);
        });
    });
});
