// what the router needs of `window.history`, so tests can step through it synchronously
export interface IRouteHistory {
    readonly hash: string;
    // the router's position of the current entry, null for an entry it did not create
    readonly index: number | null;
    push(hash: string, index: number): void;
    replace(hash: string, index: number): void;
    go(delta: number): void;
    listen(onChange: () => void): () => void;
}

const INDEX_KEY = 'routerIndex';

const stateRecord = (state: unknown): Record<string, unknown> =>
    typeof state === 'object' && state !== null ? { ...state } : {};

const indexOf = (state: unknown): number | null => {
    const index = stateRecord(state)[INDEX_KEY];
    return typeof index === 'number' ? index : null;
};

const urlWithHash = (hash: string) => {
    const url = new URL(window.location.href);
    url.hash = hash;
    return url;
};

export const createBrowserHistory = (): IRouteHistory => ({
    get hash() {
        return typeof window === 'undefined' ? '' : window.location.hash;
    },
    get index() {
        return typeof window === 'undefined' ? null : indexOf(window.history.state);
    },
    push: (hash, index) => window.history.pushState({ [INDEX_KEY]: index }, '', urlWithHash(hash)),
    replace: (hash, index) =>
        window.history.replaceState(
            { ...stateRecord(window.history.state), [INDEX_KEY]: index },
            '',
            urlWithHash(hash)
        ),
    go: (delta) => window.history.go(delta),
    // `popstate` also covers entries with the same hash; the router drops the second event of a pair
    listen: (onChange) => {
        window.addEventListener('popstate', onChange);
        window.addEventListener('hashchange', onChange);
        return () => {
            window.removeEventListener('popstate', onChange);
            window.removeEventListener('hashchange', onChange);
        };
    },
});
