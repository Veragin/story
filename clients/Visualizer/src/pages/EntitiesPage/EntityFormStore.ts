import { makeAutoObservable, runInAction } from 'mobx';
import { isEntityKind, type TEntityDto, type TEntityKind } from '@story/protocol';
import { deepEqual } from '@story/shared';
import type { TDiagnosticsOf } from '../../components/inputs/inputTypes';
import type { DraftResource } from '../../core/DraftResource/DraftResource';
import { SelectedResourceLoader } from '../../core/DraftResource/SelectedResourceLoader';
import type { EntitiesModule } from '../../modules/EntitiesModule/EntitiesModule';
import { writeResult } from '../../core/http/writeResult';
import { getUiState, setUiState } from '../../core/uiState';
import type { TRoute } from '../../shell';
import { diffEditable, editableOf, withFields } from './entityFields';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';

type TEntityFormStoreOptions = {
    entities: EntitiesModule;
    events?: StoryEvents;
    persist?: boolean;
};

const SELECTION_KEY = 'entities.selection';

type TEntitiesSelection = {
    kind: TEntityKind;
    ids: Partial<Record<TEntityKind, string>>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isEntityDto = (value: unknown): value is TEntityDto =>
    isRecord(value) && typeof value.kind === 'string' && isEntityKind(value.kind) && typeof value.id === 'string';

const sameEditable = (a: TEntityDto, b: TEntityDto) => deepEqual(editableOf(a), editableOf(b));

export class EntityFormStore {
    kind: TEntityKind = 'characters';
    lastIds: Partial<Record<TEntityKind, string>> = {};

    readonly entities: EntitiesModule;
    readonly loader: SelectedResourceLoader<TEntityDto, TEntityDto>;
    readonly resource: DraftResource<TEntityDto, TEntityDto>;
    private readonly persist: boolean;
    private readonly subscriptions: Subscriptions;

    constructor({ entities, events, persist = true }: TEntityFormStoreOptions) {
        this.entities = entities;
        this.persist = persist;
        if (persist) {
            const selection = getUiState<TEntitiesSelection | null>(SELECTION_KEY, null);
            if (isRecord(selection)) {
                this.kind = selection.kind ?? this.kind;
                this.lastIds = selection.ids ?? {};
            }
        }
        this.loader = new SelectedResourceLoader<TEntityDto, TEntityDto>({
            fetch: ({ scope, id }) =>
                isEntityKind(scope)
                    ? this.entities.fetch(scope, id)
                    : Promise.reject(new Error(`Unknown entity kind ${scope}`)),
            toDraft: (base) => base,
            sameDraft: sameEditable,
            parseCurrent: (current) => (isEntityDto(current) ? current : null),
            persistKey: (base) => `entity:${base.kind}/${base.id}`,
            write: (base, draft, version) =>
                writeResult(() => this.entities.update(base.kind, base.id, { version, ...diffEditable(base, draft) })),
            recreate: (draft) =>
                writeResult(() => this.entities.create(draft.kind, { id: draft.id, ...editableOf(draft) })),
        });
        this.resource = this.loader.resource;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.subscribe('entity', this.loader.onChange)],
            resync: () => void this.loader.refresh(),
            acquire: () => [this.entities.start()],
        });
        makeAutoObservable(this, { entities: false, loader: false, resource: false }, { autoBind: true });
    }

    get list(): TEntityDto[] {
        return this.entities.listOf(this.kind);
    }

    get selectedId(): string | null {
        return this.loader.selectedId;
    }

    get changes(): Record<string, unknown> {
        const { base, draft } = this.resource;
        return base && draft ? diffEditable(base, draft) : {};
    }

    fieldDiagnostics(field: string) {
        return this.resource.diagnostics.filter((d) => d.field === field || d.field?.startsWith(`${field}.`));
    }

    exactDiagnostics(field: string) {
        return this.resource.diagnostics.filter((d) => d.field === field);
    }

    diagnosticsUnder(prefix: string): TDiagnosticsOf {
        return (path) => this.exactDiagnostics(`${prefix}.${path}`);
    }

    lastIdOf(kind: TEntityKind): string | undefined {
        return this.lastIds[kind];
    }

    // a bare `entities` route comes back to the remembered selection
    keeps(route: TRoute): boolean {
        if (route.page !== 'entities') return false;
        if (route.kind === undefined) return true;
        return route.kind === this.kind && (route.id ?? null) === this.selectedId;
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    async show(kind: TEntityKind, id?: string | null) {
        this.kind = kind;
        if (id) this.lastIds[kind] = id;
        this.saveSelection();
        await Promise.all([
            this.entities.lists[kind] ? undefined : this.entities.loadList(kind),
            this.loader.select(id ? { scope: kind, id } : null),
        ]);
    }

    setField(key: string, value: unknown) {
        this.setFields({ [key]: value });
    }

    setFields(patch: Record<string, unknown>) {
        const draft = this.resource.draft;
        if (draft) this.resource.edit(withFields(draft, patch));
    }

    refreshSelected(): Promise<void> {
        return this.loader.refresh();
    }

    async remove(): Promise<boolean> {
        const base = this.resource.base;
        if (!base) return false;
        const removed = await this.resource.remove(() =>
            writeResult(() => this.entities.remove(base.kind, base.id, base.version))
        );
        if (!removed) return false;
        runInAction(() => {
            if (this.lastIds[base.kind] === base.id) delete this.lastIds[base.kind];
            this.saveSelection();
            if (this.loader.isSelected(base.kind, base.id)) this.loader.deselect();
        });
        return true;
    }

    private saveSelection() {
        if (this.persist) setUiState<TEntitiesSelection>(SELECTION_KEY, { kind: this.kind, ids: this.lastIds });
    }
}
