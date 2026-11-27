import { makeAutoObservable, runInAction } from 'mobx';
import type { TCatalogEntryDto, TChangeEvent, TValueRecord } from '@story/protocol';
import { deepEqual } from '@story/shared';
import { errorMessage } from '../../core/http/errorMessage';
import { ApiError } from '../../core/http/ApiError';
import { DraftResource } from '../../core/DraftResource/DraftResource';
import type { EntitiesModule } from '../../modules/EntitiesModule/EntitiesModule';
import { writeResult } from '../../core/http/writeResult';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';
import { Latest } from '../../core/Latest';

type TCatalogFormStoreOptions = {
    entities: EntitiesModule;
    events?: StoryEvents;
};

const isCatalogEntry = (value: unknown): value is TCatalogEntryDto =>
    typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'catalog';

export class CatalogFormStore {
    catalog: string | null = null;
    selectedId: string | null = null;
    loading = false;
    notFound = false;

    readonly entities: EntitiesModule;
    readonly resource: DraftResource<TCatalogEntryDto, TValueRecord>;
    private lastIds: Record<string, string> = {};
    private readonly subscriptions: Subscriptions;
    private readonly latestLoad = new Latest();

    constructor({ entities, events }: TCatalogFormStoreOptions) {
        this.entities = entities;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.subscribe('catalog', this.onCatalogEvent)],
            resync: () => void this.refreshSelected(),
            acquire: () => [this.entities.start()],
        });
        this.resource = new DraftResource<TCatalogEntryDto, TValueRecord>({
            toDraft: (base) => base.values,
            sameDraft: deepEqual,
            parseCurrent: (current) => (isCatalogEntry(current) ? current : null),
            persistKey: (base) => `catalog:${base.catalog}/${base.id}`,
            write: (base, values, version) =>
                writeResult(() => this.entities.updateCatalogEntry(base.catalog, base.id, { version, values })),
            recreate: (values) => this.recreate(values),
            onGone: () => {
                this.notFound = true;
            },
        });
        makeAutoObservable<CatalogFormStore, 'latestLoad'>(
            this,
            { entities: false, latestLoad: false },
            { autoBind: true }
        );
    }

    get list(): TCatalogEntryDto[] {
        return this.catalog ? this.entities.catalogOf(this.catalog) : [];
    }

    lastIdOf(catalog: string): string | undefined {
        return this.lastIds[catalog];
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    async show(catalog: string, id?: string) {
        const nextId = id ?? null;
        const changed = catalog !== this.catalog || nextId !== this.selectedId;
        this.catalog = catalog;
        if (nextId) this.lastIds[catalog] = nextId;
        if (!(catalog in this.entities.catalogs)) void this.entities.loadCatalog(catalog);
        if (!changed) return;
        this.selectedId = nextId;
        this.notFound = false;
        this.resource.reset();
        if (nextId) await this.load(catalog, nextId);
    }

    setValues(values: TValueRecord) {
        this.resource.edit(values);
    }

    async remove(): Promise<boolean> {
        const base = this.resource.base;
        if (!base) return false;
        const removed = await this.resource.remove(() =>
            writeResult(() => this.entities.removeCatalogEntry(base.catalog, base.id, base.version))
        );
        if (removed) {
            runInAction(() => {
                if (this.lastIds[base.catalog] === base.id) delete this.lastIds[base.catalog];
                if (this.catalog === base.catalog && this.selectedId === base.id) this.selectedId = null;
            });
        }
        return removed;
    }

    async refreshSelected(force = false) {
        const catalog = this.catalog;
        const id = this.selectedId;
        if (!catalog || !id) return;
        const isLatest = this.latestLoad.next();
        let current: TCatalogEntryDto | null;
        try {
            current = await this.entities.fetchCatalogEntry(catalog, id);
        } catch (e) {
            if (!(e instanceof ApiError && e.isNotFound)) {
                runInAction(() => this.resource.showLoadError(errorMessage(e)));
                return;
            }
            current = null;
        }
        runInAction(() => {
            if (!isLatest() || this.catalog !== catalog || this.selectedId !== id) return;
            this.resource.external(current, force);
            if (current) this.notFound = false;
        });
    }

    private async load(catalog: string, id: string) {
        const isLatest = this.latestLoad.next();
        this.loading = true;
        try {
            const entry = await this.entities.fetchCatalogEntry(catalog, id);
            runInAction(() => {
                if (isLatest()) this.resource.load(entry);
            });
        } catch (e) {
            runInAction(() => {
                if (!isLatest()) return;
                if (e instanceof ApiError && e.isNotFound) this.notFound = true;
                else this.resource.showLoadError(errorMessage(e));
            });
        } finally {
            runInAction(() => {
                if (isLatest()) this.loading = false;
            });
        }
    }

    private recreate(values: TValueRecord) {
        const { catalog, selectedId } = this;
        if (!catalog || !selectedId) return Promise.resolve({ status: 'error' as const, message: 'Nothing selected' });
        return writeResult(() => this.entities.createCatalogEntry(catalog, { id: selectedId, values }));
    }

    private onCatalogEvent(event: TChangeEvent) {
        const [catalog, id = '*'] = event.id.split('/');
        if (catalog === this.catalog && this.selectedId && (id === '*' || id === this.selectedId)) {
            void this.refreshSelected();
        }
    }
}
