import { makeAutoObservable, observable } from 'mobx';
import { isEngineSection, type TEngineSection } from '@story/protocol';
import { getUiState, setUiState } from '../core/uiState';
import { leaveGuard } from './LeaveGuard';
import { createBrowserHistory, type IRouteHistory } from './routeHistory';

export const ENTITY_KINDS = ['characters', 'locations', 'npcs', 'items'] as const;
export type TEntityKind = (typeof ENTITY_KINDS)[number];

export const STRUCTURE_SECTIONS = ['classes', 'types', 'literals'] as const;
export type TStructureSection = (typeof STRUCTURE_SECTIONS)[number];

export const SETTINGS_SECTIONS = ['general', 'ai', 'git'] as const;
export type TSettingsSection = (typeof SETTINGS_SECTIONS)[number];

export type TRoute =
    | { page: 'map'; mapId?: string }
    | { page: 'timeline' }
    | { page: 'chapter'; chapterId: string }
    | { page: 'entities'; kind?: TEntityKind; id?: string }
    | { page: 'catalog'; catalog: string; id?: string }
    | { page: 'structure'; section?: TStructureSection; name?: string }
    | { page: 'engine'; section?: TEngineSection }
    | { page: 'settings'; section?: TSettingsSection }
    | { page: 'canvas' }
    | { page: 'inputs' };

export type TPage = TRoute['page'];

export const DEFAULT_ROUTE: TRoute = { page: 'map' };

const LAST_ROUTE_KEY = 'shell.lastRoute';

const isEntityKind = (value: string): value is TEntityKind => ENTITY_KINDS.some((kind) => kind === value);

const isStructureSection = (value: string): value is TStructureSection =>
    STRUCTURE_SECTIONS.some((section) => section === value);

const isSettingsSection = (value: string): value is TSettingsSection =>
    SETTINGS_SECTIONS.some((section) => section === value);

const decode = (part: string) => {
    try {
        return decodeURIComponent(part);
    } catch {
        return part;
    }
};

export const parseHash = (hash: string): TRoute | null => {
    const path = hash.replace(/^#/, '').replace(/^\/+|\/+$/g, '');
    const parts = path === '' ? [] : path.split('/').map(decode);

    switch (parts[0]) {
        case 'map':
            if (parts.length === 1) return { page: 'map' };
            return parts.length === 2 && parts[1] ? { page: 'map', mapId: parts[1] } : null;
        case 'timeline':
            if (parts.length === 1) return { page: 'timeline' };
            if (parts.length === 3 && parts[1] === 'chapter' && parts[2]) {
                return { page: 'chapter', chapterId: parts[2] };
            }
            return null;
        case 'entities': {
            if (parts.length === 1) return { page: 'entities' };
            if (parts[1] === 'catalogs') {
                if (!parts[2] || parts.length > 4) return null;
                return parts[3]
                    ? { page: 'catalog', catalog: parts[2], id: parts[3] }
                    : { page: 'catalog', catalog: parts[2] };
            }
            const kind = parts[1];
            if (!isEntityKind(kind) || parts.length > 3) return null;
            return parts[2] ? { page: 'entities', kind, id: parts[2] } : { page: 'entities', kind };
        }
        case 'structure': {
            if (parts.length === 1) return { page: 'structure' };
            const section = parts[1];
            if (!isStructureSection(section) || parts.length > 3) return null;
            return parts[2] ? { page: 'structure', section, name: parts[2] } : { page: 'structure', section };
        }
        case 'engine': {
            if (parts.length === 1) return { page: 'engine' };
            const section = parts[1];
            return parts.length === 2 && isEngineSection(section) ? { page: 'engine', section } : null;
        }
        case 'settings': {
            if (parts.length === 1) return { page: 'settings' };
            const section = parts[1];
            return parts.length === 2 && isSettingsSection(section) ? { page: 'settings', section } : null;
        }
        case '_canvas':
            return parts.length === 1 ? { page: 'canvas' } : null;
        case '_inputs':
            return parts.length === 1 ? { page: 'inputs' } : null;
        default:
            return null;
    }
};

export const routeToHash = (route: TRoute): string => {
    const enc = encodeURIComponent;
    switch (route.page) {
        case 'map':
            return route.mapId ? `#/map/${enc(route.mapId)}` : '#/map';
        case 'timeline':
            return '#/timeline';
        case 'chapter':
            return `#/timeline/chapter/${enc(route.chapterId)}`;
        case 'entities':
            if (!route.kind) return '#/entities';
            return route.id ? `#/entities/${route.kind}/${enc(route.id)}` : `#/entities/${route.kind}`;
        case 'catalog':
            return route.id
                ? `#/entities/catalogs/${enc(route.catalog)}/${enc(route.id)}`
                : `#/entities/catalogs/${enc(route.catalog)}`;
        case 'structure':
            if (!route.section) return '#/structure';
            return route.name ? `#/structure/${route.section}/${enc(route.name)}` : `#/structure/${route.section}`;
        case 'engine':
            return route.section ? `#/engine/${route.section}` : '#/engine';
        case 'settings':
            return route.section ? `#/settings/${route.section}` : '#/settings';
        case 'canvas':
            return '#/_canvas';
        case 'inputs':
            return '#/_inputs';
    }
};

export interface IRouteGuard {
    blocks(route: TRoute): boolean;
    confirm(route: TRoute): Promise<boolean>;
}

type TRouterOptions = {
    history?: IRouteHistory;
    guard?: IRouteGuard;
};

type TTraversal = {
    route: TRoute;
    delta: number;
    phase: 'undo' | 'asking' | 'redo' | 'revert';
    // the index our own `history.go` is heading to
    expect: number | null;
};

const isEmptyHash = (hash: string) => hash === '' || hash === '#';

const isPlainClick = (event: MouseEvent) =>
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey;

const sameDocumentHash = (link: HTMLAnchorElement): string | null => {
    if (link.hasAttribute('download') || (link.target !== '' && link.target !== '_self')) return null;
    const url = new URL(link.href);
    const here = new URL(window.location.href);
    const sameDocument = url.origin === here.origin && url.pathname === here.pathname && url.search === here.search;
    return sameDocument && url.hash !== '' ? url.hash : null;
};

export class Router {
    route: TRoute;
    private index = 0;
    private started = false;
    private pending = false;
    private traversal: TTraversal | null = null;
    private lastSeen = '';
    private unlisten: (() => void) | null = null;
    private readonly history: IRouteHistory;
    private readonly guard: IRouteGuard | null;

    constructor({ history = createBrowserHistory(), guard }: TRouterOptions = {}) {
        this.history = history;
        this.guard = guard ?? null;
        this.route = parseHash(history.hash) ?? parseHash(getUiState<string>(LAST_ROUTE_KEY, '')) ?? DEFAULT_ROUTE;
        makeAutoObservable<
            Router,
            'history' | 'guard' | 'traversal' | 'lastSeen' | 'index' | 'pending' | 'started' | 'unlisten'
        >(
            this,
            {
                route: observable.ref,
                history: false,
                guard: false,
                traversal: false,
                lastSeen: false,
                index: false,
                pending: false,
                started: false,
                unlisten: false,
            },
            { autoBind: true }
        );
    }

    start() {
        if (this.started) return;
        this.started = true;
        this.index = this.history.index ?? 0;
        const initial = isEmptyHash(this.history.hash) ? this.route : parseHash(this.history.hash);
        this.show(initial ?? DEFAULT_ROUTE, 'replace');
        const unlistenHistory = this.history.listen(this.onHistoryChange);
        document.addEventListener('click', this.onClick);
        this.unlisten = () => {
            unlistenHistory();
            document.removeEventListener('click', this.onClick);
        };
    }

    stop() {
        if (!this.started) return;
        this.started = false;
        this.traversal = null;
        this.pending = false;
        this.unlisten?.();
        this.unlisten = null;
    }

    navigate(route: TRoute, options: { replace?: boolean } = {}) {
        if (this.pending || this.traversal) return;
        const mode = options.replace ? 'replace' : 'push';
        const leaving = routeToHash(route) !== routeToHash(this.route);
        if (!leaving && mode === 'push') return;
        if (!leaving || !this.guard?.blocks(route)) {
            this.show(route, mode);
            return;
        }
        void this.confirmThenShow(route, mode);
    }

    href(route: TRoute) {
        return routeToHash(route);
    }

    private async confirmThenShow(route: TRoute, mode: 'push' | 'replace') {
        this.pending = true;
        const ok = await this.confirm(route);
        this.pending = false;
        if (ok && this.started) this.show(route, mode);
    }

    private confirm(route: TRoute): Promise<boolean> {
        return this.guard ? this.guard.confirm(route) : Promise.resolve(true);
    }

    private show(route: TRoute, mode: 'push' | 'replace' | 'none') {
        const hash = routeToHash(route);
        if (mode === 'push') {
            this.index++;
            this.history.push(hash, this.index);
        } else if (mode === 'replace') {
            this.history.replace(hash, this.index);
        }
        this.route = route;
        this.lastSeen = this.entryKey();
        setUiState(LAST_ROUTE_KEY, hash);
    }

    private entryKey() {
        return `${this.history.index ?? ''}${this.history.hash}`;
    }

    private arrive(index: number) {
        this.index = index;
        const parsed = parseHash(this.history.hash);
        if (parsed === null) this.show(DEFAULT_ROUTE, 'replace');
        else this.show(parsed, 'none');
    }

    // Back and Forward can't be cancelled: step back to where we were, ask, then step again
    private onHistoryChange() {
        let index = this.history.index;
        if (index === null) {
            index = this.index + 1;
            this.history.replace(this.history.hash, index);
        }
        const seen = this.entryKey();
        if (seen === this.lastSeen) return;
        this.lastSeen = seen;
        const traversal = this.traversal;
        if (traversal) {
            this.continueTraversal(traversal, index);
            return;
        }
        const delta = index - this.index;
        const route = parseHash(this.history.hash) ?? DEFAULT_ROUTE;
        const leaving = routeToHash(route) !== routeToHash(this.route);
        if (delta === 0 || !leaving || (!this.pending && !this.guard?.blocks(route))) {
            this.arrive(index);
            return;
        }
        // while a navigation waits for its prompt, a step through history is only undone
        this.traversal = { route, delta, phase: this.pending ? 'revert' : 'undo', expect: this.index };
        this.history.go(-delta);
    }

    private continueTraversal(traversal: TTraversal, index: number) {
        if (index === traversal.expect) {
            traversal.expect = null;
            if (traversal.phase === 'undo') {
                traversal.phase = 'asking';
                void this.askTraversal(traversal);
            } else if (traversal.phase === 'redo') {
                this.traversal = null;
                this.arrive(index);
            } else if (traversal.phase === 'revert') {
                this.traversal = null;
            }
            return;
        }
        if (traversal.expect === null) {
            // moved again while the prompt is open: back to where we are
            traversal.expect = this.index;
            this.history.go(this.index - index);
            return;
        }
        // raced with our own step: follow the address bar rather than fight it
        this.traversal = null;
        this.arrive(index);
    }

    private async askTraversal(traversal: TTraversal) {
        const ok = await this.confirm(traversal.route);
        if (this.traversal !== traversal) return;
        if (!ok) {
            this.traversal = null;
            return;
        }
        traversal.phase = 'redo';
        traversal.expect = this.index + traversal.delta;
        this.history.go(traversal.delta);
    }

    private onClick(event: MouseEvent) {
        if (!isPlainClick(event) || !(event.target instanceof Element)) return;
        const link = event.target.closest('a[href]');
        if (!(link instanceof HTMLAnchorElement)) return;
        const hash = sameDocumentHash(link);
        const route = hash === null ? null : parseHash(hash);
        if (route === null) return;
        event.preventDefault();
        this.navigate(route);
    }
}

export const router = new Router({ guard: leaveGuard });
