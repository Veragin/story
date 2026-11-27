import { makeAutoObservable, runInAction } from 'mobx';
import type { TCatalogEntryDto, TValueRecord } from '@story/protocol';
import { deepEqual } from '@story/shared';
import type { DraftResource } from '../../core/DraftResource/DraftResource';
import { SelectedResourceLoader } from '../../core/DraftResource/SelectedResourceLoader';
import type { EntitiesModule } from '../../modules/EntitiesModule/EntitiesModule';
import { writeResult } from '../../core/http/writeResult';
import type { TRoute } from '../../shell';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';

type TCatalogFormStoreOptions = {
    entities: EntitiesModule;
    events?: StoryEvents;
};

const isCatalogEntry = (value: unknown): value is TCatalogEntryDto =>
    typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'catalog';

export class CatalogFormStore {
    catalog: string | null = null;

    readonly entities: EntitiesModule;
    readonly loader: SelectedResourceLoader<TCatalogEntryDto, TValueRecord>;
    readonly resource: DraftResource<TCatalogEntryDto, TValueRecord>;
    private lastIds: Record<string, string> = {};
    private readonly subscriptions: Subscriptions;

    constructor({ entities, events }: TCatalogFormStoreOptions) {
        this.entities = entities;
        this.loader = new SelectedResourceLoader<TCatalogEntryDto, TValueRecord>({
            fetch: ({ scope, id }) => this.entities.fetchCatalogEntry(scope, id),
            toDraft: (base) => base.values,
            sameDraft: deepEqual,
            parseCurrent: (current) => (isCatalogEntry(current) ? current : null),
            persistKey: (base) => `catalog:${base.catalog}/${base.id}`,
            write: (base, values, version) =>
                writeResult(() => this.entities.updateCatalogEntry(base.catalog, base.id, { version, values })),
            recreate: (values) => this.recreate(values),
        });
        this.resource = this.loader.resource;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.subscribe('catalog', this.loader.onChange)],
            resync: () => void this.loader.refresh(),
            acquire: () => [this.entities.start()],
        });
        makeAutoObservable(this, { entities: false, loader: false, resource: false }, { autoBind: true });
    }

    get list(): TCatalogEntryDto[] {
        return this.catalog ? this.entities.catalogOf(this.catalog) : [];
    }

    get selectedId(): string | null {
        return this.loader.selectedId;
    }

    lastIdOf(catalog: string): string | undefined {
        return this.lastIds[catalog];
    }

    keeps(route: TRoute): boolean {
        return route.page === 'catalog' && route.catalog === this.catalog && (route.id ?? null) === this.selectedId;
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    async show(catalog: string, id?: string) {
        this.catalog = catalog;
        if (id) this.lastIds[catalog] = id;
        if (!(catalog in this.entities.catalogs)) void this.entities.loadCatalog(catalog);
        await this.loader.select(id ? { scope: catalog, id } : null);
    }

    setValues(values: TValueRecord) {
        this.resource.edit(values);
    }

    refreshSelected(): Promise<void> {
        return this.loader.refresh();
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
                if (this.loader.isSelected(base.catalog, base.id)) this.loader.deselect();
            });
        }
        return removed;
    }

    private recreate(values: TValueRecord) {
        const selection = this.loader.selection;
        if (!selection) return Promise.resolve({ status: 'error' as const, message: 'Nothing selected' });
        return writeResult(() => this.entities.createCatalogEntry(selection.scope, { id: selection.id, values }));
    }
}
