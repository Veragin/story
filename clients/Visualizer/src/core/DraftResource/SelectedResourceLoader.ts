import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { TChangeEvent, TVersion } from '@story/protocol';
import { ApiError } from '../http/ApiError';
import { errorMessage } from '../http/errorMessage';
import { Latest } from '../Latest';
import { DraftResource, type TDraftResourceOptions, type TResourceStatus } from './DraftResource';

export type TSelection = { scope: string; id: string };

export type TSelectedStatus = TResourceStatus | 'not-found';

export type TSelectedResourceLoaderOptions<T extends { version: TVersion }, D> = TDraftResourceOptions<T, D> & {
    fetch: (selection: TSelection) => Promise<T>;
};

const sameSelection = (a: TSelection | null, b: TSelection | null) =>
    a === b || (a !== null && b !== null && a.scope === b.scope && a.id === b.id);

const isNotFound = (e: unknown) => e instanceof ApiError && e.isNotFound;

export class SelectedResourceLoader<T extends { version: TVersion }, D> {
    selection: TSelection | null = null;
    loading = false;
    notFound = false;

    readonly resource: DraftResource<T, D>;
    private readonly fetch: (selection: TSelection) => Promise<T>;
    // a load or refresh answered after the selection changed must not land in the new one
    private readonly latest = new Latest();

    constructor({ fetch, onGone, ...options }: TSelectedResourceLoaderOptions<T, D>) {
        this.fetch = fetch;
        this.resource = new DraftResource<T, D>({
            ...options,
            onGone: () => {
                this.notFound = true;
                onGone?.();
            },
        });
        makeAutoObservable<SelectedResourceLoader<T, D>, 'fetch' | 'latest'>(
            this,
            { resource: false, fetch: false, latest: false, selection: observable.ref },
            { autoBind: true }
        );
    }

    get selectedId(): string | null {
        return this.selection?.id ?? null;
    }

    get status(): TSelectedStatus {
        if (this.notFound) return 'not-found';
        if (this.loading) return 'loading';
        return this.resource.status;
    }

    isSelected(scope: string, id: string): boolean {
        return sameSelection(this.selection, { scope, id });
    }

    async select(selection: TSelection | null) {
        if (sameSelection(selection, this.selection)) return;
        this.selection = selection;
        this.notFound = false;
        this.loading = false;
        this.latest.invalidate();
        this.resource.reset();
        if (selection) await this.load(selection);
    }

    deselect() {
        this.selection = null;
        this.notFound = false;
        this.loading = false;
        this.latest.invalidate();
    }

    async refresh(force = false) {
        const selection = this.selection;
        if (!selection) return;
        const isLatest = this.latest.next();
        let current: T | null;
        try {
            current = await this.fetch(selection);
        } catch (e) {
            if (!isNotFound(e)) {
                runInAction(() => {
                    if (isLatest()) this.resource.showLoadError(errorMessage(e));
                });
                return;
            }
            current = null;
        }
        runInAction(() => {
            if (!isLatest() || this.selection !== selection) return;
            this.resource.external(current, force);
            if (current) this.notFound = false;
        });
    }

    // events name `<scope>/<id>`, or `<scope>` or `<scope>/*` when the whole scope changed
    onChange(event: TChangeEvent) {
        const [scope, id = '*'] = event.id.split('/');
        const selection = this.selection;
        if (selection?.scope === scope && (id === '*' || id === selection.id)) void this.refresh();
    }

    private async load(selection: TSelection) {
        const isLatest = this.latest.next();
        this.loading = true;
        try {
            const base = await this.fetch(selection);
            runInAction(() => {
                if (isLatest()) this.resource.load(base);
            });
        } catch (e) {
            runInAction(() => {
                if (!isLatest()) return;
                if (isNotFound(e)) this.notFound = true;
                else this.resource.showLoadError(errorMessage(e));
            });
        } finally {
            runInAction(() => {
                if (isLatest()) this.loading = false;
            });
        }
    }
}
