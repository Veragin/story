import { makeAutoObservable, observable, runInAction } from 'mobx';
import {
    ENTITY_KINDS,
    isEntityKind,
    type TCatalogEntryDto,
    type TChangeEvent,
    type TChapterDto,
    type TClearedReferencesDto,
    type TCreateCatalogEntryBody,
    type TDeleteReferencesDto,
    type TCreateEntityBody,
    type TEntityDto,
    type TEntityDtoByKind,
    type TEntityKind,
    type TProjectDto,
    type TRefTarget,
    type TUpdateCatalogEntryBody,
    type TUpdateEntityBody,
    type TVersion,
} from '@story/protocol';
import { errorMessage } from '../../core/http/errorMessage';
import type { TOption } from '../../domain/structure/option';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';
import type { StoryModule } from '../StoryModule/StoryModule';
import type { TEntitiesApi } from './entitiesApi';

// the chapters come from another domain, read through the flat API until it is a module
type TChapterReads = {
    getChapter: (chapterId: string) => Promise<TChapterDto>;
};

type TEntitiesModuleOptions = {
    api: TEntitiesApi;
    story: Pick<StoryModule, 'getProject'>;
    chapters: TChapterReads;
    events?: StoryEvents;
};

const isOfKind = <K extends TEntityKind>(kind: K, entity: TEntityDto): entity is TEntityDtoByKind[K] =>
    entity.kind === kind;

const ofKind = <K extends TEntityKind>(kind: K, entity: TEntityDto): TEntityDtoByKind[K] => {
    if (isOfKind(kind, entity)) return entity;
    throw new Error(`Expected one of ${kind}, got ${entity.kind}/${entity.id}`);
};

const kindOfEventId = (eventId: string): TEntityKind | null => {
    const kind = eventId.split('/')[0];
    return isEntityKind(kind) ? kind : null;
};

export class EntitiesModule {
    lists: Partial<Record<TEntityKind, TEntityDto[]>> = {};
    listLoading = false;
    listError: string | null = null;
    project: TProjectDto | null = null;
    catalogs: Record<string, TCatalogEntryDto[]> = {};

    private readonly api: TEntitiesApi;
    private readonly story: Pick<StoryModule, 'getProject'>;
    private readonly chapters: TChapterReads;
    private readonly subscriptions: Subscriptions;
    private listTokens: Partial<Record<TEntityKind, number>> = {};

    constructor({ api, story, chapters, events }: TEntitiesModuleOptions) {
        this.api = api;
        this.story = story;
        this.chapters = chapters;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [
                events.subscribe('entity', this.onEntityEvent),
                events.subscribe('project', this.onProjectEvent),
                events.subscribe('catalog', this.onCatalogEvent),
            ],
            resync: () => void this.refreshAll(),
            onStart: () => void (this.project ? this.refreshAll() : this.loadProject()),
        });
        makeAutoObservable<EntitiesModule, 'api' | 'story' | 'chapters'>(
            this,
            {
                api: false,
                story: false,
                chapters: false,
                // Replaced, never mutated: plain objects stay plain (the api deep-clones bodies).
                lists: observable.ref,
                project: observable.ref,
                catalogs: observable.ref,
            },
            { autoBind: true }
        );
    }

    listOf(kind: TEntityKind): TEntityDto[] {
        return this.lists[kind] ?? [];
    }

    idsOf(kind: TEntityKind): string[] {
        return this.lists[kind]?.map((e) => e.id) ?? this.project?.[kind].map((e) => e.id) ?? [];
    }

    optionsOf(target: TRefTarget): TOption[] {
        switch (target.source) {
            case 'entities': {
                const names = new Map(this.project?.[target.kind].map((e) => [e.id, e.name]));
                return this.idsOf(target.kind).map((id) => ({ id, label: names.get(id) }));
            }
            case 'chapters':
                return this.project?.chapters.map((c) => ({ id: c.id, label: c.name })) ?? [];
            case 'catalog':
                return this.catalogOf(target.catalog).map(({ id, values }) => ({
                    id,
                    label: typeof values.name === 'string' ? values.name : undefined,
                }));
        }
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    async loadList(kind: TEntityKind) {
        const token = (this.listTokens[kind] ?? 0) + 1;
        this.listTokens[kind] = token;
        this.listLoading = true;
        this.listError = null;
        try {
            const { entities } = await this.api.listEntities({ kind });
            runInAction(() => {
                if (this.listTokens[kind] === token) this.lists = { ...this.lists, [kind]: entities };
            });
        } catch (e) {
            runInAction(() => {
                if (this.listTokens[kind] === token) this.listError = errorMessage(e);
            });
        } finally {
            runInAction(() => {
                if (this.listTokens[kind] === token) this.listLoading = false;
            });
        }
    }

    async loadCatalog(name: string) {
        try {
            const { entries } = await this.api.listCatalogEntries({ name });
            runInAction(() => {
                this.catalogs = { ...this.catalogs, [name]: entries };
            });
        } catch {
            // the ids stay unknown; a picked id is shown as outside the options
        }
    }

    ensureCatalogs(names: readonly string[]) {
        names.filter((name) => !(name in this.catalogs)).forEach((name) => void this.loadCatalog(name));
    }

    async loadProject() {
        try {
            const project = await this.story.getProject();
            runInAction(() => {
                this.project = project;
            });
        } catch {
            // pickers fall back to the lists; the page still works
        }
    }

    // after a reconnect events may have been missed
    async refreshAll() {
        const kinds = ENTITY_KINDS.filter((kind) => this.lists[kind]);
        await Promise.all([
            ...kinds.map((k) => this.loadList(k)),
            ...Object.keys(this.catalogs).map((name) => this.loadCatalog(name)),
            this.loadProject(),
        ]);
    }

    async fetchList<K extends TEntityKind>(kind: K): Promise<TEntityDtoByKind[K][]> {
        const { entities } = await this.api.listEntities({ kind });
        return entities.filter((entity) => isOfKind(kind, entity));
    }

    async fetch<K extends TEntityKind>(kind: K, id: string): Promise<TEntityDtoByKind[K]> {
        return ofKind(kind, await this.api.getEntity({ kind, id }));
    }

    async create<K extends TEntityKind>(kind: K, body: TCreateEntityBody<K>): Promise<TEntityDtoByKind[K]> {
        const created = ofKind(kind, await this.api.createEntity({ kind }, body));
        runInAction(() => {
            const list = this.lists[kind];
            if (list && !list.some((e) => e.id === created.id))
                this.lists = { ...this.lists, [kind]: [...list, created] };
        });
        void this.loadProject();
        return created;
    }

    async update<K extends TEntityKind>(kind: K, id: string, body: TUpdateEntityBody<K>): Promise<TEntityDtoByKind[K]> {
        const saved = ofKind(kind, await this.api.updateEntity({ kind, id }, body));
        runInAction(() => this.replaceInList(saved));
        return saved;
    }

    async remove(kind: TEntityKind, id: string, version: TVersion): Promise<TClearedReferencesDto> {
        const removed = await this.api.deleteEntity({ kind, id }, { version });
        runInAction(() => {
            const list = this.lists[kind];
            if (list) this.lists = { ...this.lists, [kind]: list.filter((e) => e.id !== id) };
        });
        void this.loadProject();
        return removed;
    }

    deleteReferences(kind: TEntityKind, id: string): Promise<TDeleteReferencesDto> {
        return this.api.getEntityReferences({ kind, id });
    }

    catalogOf(name: string): TCatalogEntryDto[] {
        return this.catalogs[name] ?? [];
    }

    fetchCatalogEntry(name: string, id: string): Promise<TCatalogEntryDto> {
        return this.api.getCatalogEntry({ name, id });
    }

    async createCatalogEntry(name: string, body: TCreateCatalogEntryBody): Promise<TCatalogEntryDto> {
        const created = await this.api.createCatalogEntry({ name }, body);
        runInAction(() => this.putCatalogEntry(created));
        return created;
    }

    async updateCatalogEntry(name: string, id: string, body: TUpdateCatalogEntryBody): Promise<TCatalogEntryDto> {
        const saved = await this.api.updateCatalogEntry({ name, id }, body);
        runInAction(() => this.putCatalogEntry(saved));
        return saved;
    }

    async removeCatalogEntry(name: string, id: string, version: TVersion): Promise<TClearedReferencesDto> {
        const removed = await this.api.deleteCatalogEntry({ name, id }, { version });
        runInAction(() => {
            this.catalogs = { ...this.catalogs, [name]: this.catalogOf(name).filter((e) => e.id !== id) };
        });
        return removed;
    }

    catalogDeleteReferences(name: string, id: string): Promise<TDeleteReferencesDto> {
        return this.api.getCatalogEntryReferences({ name, id });
    }

    async passageIdsOf(characterId: string): Promise<string[]> {
        const chapters = (this.project?.chapters ?? []).filter((c) => c.characterIds.includes(characterId));
        const results = await Promise.all(chapters.map((c) => this.chapters.getChapter(c.id).catch(() => null)));
        return results.flatMap((ch) => ch?.characters.find((c) => c.characterId === characterId)?.passageIds ?? []);
    }

    private onEntityEvent(event: TChangeEvent) {
        const kind = kindOfEventId(event.id);
        if (kind && this.lists[kind]) void this.loadList(kind);
        if (event.op === 'created' || event.op === 'deleted') void this.loadProject();
    }

    private onCatalogEvent(event: TChangeEvent) {
        const name = event.id.split('/')[0];
        if (name in this.catalogs) void this.loadCatalog(name);
    }

    private onProjectEvent() {
        void this.refreshAll();
    }

    private putCatalogEntry(entry: TCatalogEntryDto) {
        const list = this.catalogOf(entry.catalog);
        const next = list.some((e) => e.id === entry.id)
            ? list.map((e) => (e.id === entry.id ? entry : e))
            : [...list, entry];
        this.catalogs = { ...this.catalogs, [entry.catalog]: next };
    }

    private replaceInList(entity: TEntityDto) {
        const list = this.lists[entity.kind];
        if (list) this.lists = { ...this.lists, [entity.kind]: list.map((e) => (e.id === entity.id ? entity : e)) };
    }
}
