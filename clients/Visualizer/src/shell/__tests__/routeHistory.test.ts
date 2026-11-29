// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createBrowserHistory } from '../routeHistory';

describe('createBrowserHistory', () => {
    it('keeps the router index in history.state next to other state', () => {
        const history = createBrowserHistory();
        window.history.replaceState({ other: 1 }, '', '#/map');
        expect(history.index).toBeNull();
        history.replace('#/timeline', 3);
        expect(window.history.state).toEqual({ other: 1, routerIndex: 3 });
        expect(history.hash).toBe('#/timeline');
        history.push('#/engine', 4);
        expect(window.history.state).toEqual({ routerIndex: 4 });
        expect(history.index).toBe(4);
        expect(window.location.hash).toBe('#/engine');
    });

    it('listens to popstate and hashchange until released', () => {
        const history = createBrowserHistory();
        const onChange = vi.fn();
        const release = history.listen(onChange);
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        expect(onChange).toHaveBeenCalledTimes(2);
        release();
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        expect(onChange).toHaveBeenCalledTimes(2);
    });
});
