import { makeAutoObservable, observable, runInAction } from 'mobx';
import {
    refTarget,
    structFieldsOf,
    type TCreateLiteralBody,
    type TCreateTypeBody,
    type TDataTypeDto,
    type TFieldDesc,
    type TLiteralDto,
    type TOkDto,
    type TRefTarget,
    type TStructTypeDto,
    type TStructureDto,
    type TUpdateLiteralBody,
    type TUpdateTypeBody,
    type TUpdateTypeDto,
    type TVersion,
} from '@story/protocol';
import { errorMessage } from '../../core/http/errorMessage';
import { ApiError } from '../../core/http/ApiError';
import { failureOf } from '../../core/http/writeResult';
import { failureMessage, type TWriteResult } from '../../utils/writeFailure';
import type { TOption } from '../../utils/option';
import {
    literalsVisibleIn,
    refTypeNamesOf,
    structNamesVisibleIn,
    type IStructureContext,
    type TVisibilityScope,
} from '../../domain/structure/structureContext';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';
import type { TStructureApi } from './structureApi';
import { Latest } from '../../core/Latest';

export type TPrivateMembers = {
    types: readonly TStructTypeDto[];
    literals: readonly TLiteralDto[];
};

type TStructureEntities = {
    optionsOf(target: TRefTarget): TOption[];
    ensureCatalogs(names: readonly string[]): void;
    start(): () => void;
};

type TStructureModuleOptions = {
    api: TStructureApi;
    events?: StoryEvents;
    entities: TStructureEntities;
};

const EMPTY_STRUCTURE: TStructureDto = { version: '', literals: [], types: [] };

const replaceByName = <T extends { name: string }>(list: readonly T[], item: T): T[] =>
    list.some((x) => x.name === item.name) ? list.map((x) => (x.name === item.name ? item : x)) : [...list, item];

const withoutName = <T extends { name: string }>(list: readonly T[], name: string): T[] =>
    list.filter((x) => x.name !== name);

export class StructureModule implements IStructureContext {
    structure: TStructureDto | null = null;
    loading = false;
    error: string | null = null;
    // a refused write the author did not see as a returned result (the LiteralInput "+ Add" path)
    writeError: string | null = null;

    private readonly api: TStructureApi;
    private readonly entities: TStructureEntities;
    private readonly subscriptions: Subscriptions;
    private readonly latestLoad = new Latest();

    constructor({ api, events, entities }: TStructureModuleOptions) {
        this.api = api;
        this.entities = entities;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.subscribe('structure', () => void this.load())],
            resync: () => void this.load(),
            acquire: () => [this.entities.start()],
            onStart: () => void this.load(),
        });
        makeAutoObservable<StructureModule, 'api' | 'entities' | 'latestLoad'>(
            this,
            { api: false, entities: false, latestLoad: false, structure: observable.ref },
            { autoBind: true }
        );
    }

    get loaded(): boolean {
        return this.structure !== null;
    }

    get literals(): readonly TLiteralDto[] {
        return this.structure?.literals ?? [];
    }

    get types(): readonly TStructTypeDto[] {
        return this.structure?.types ?? [];
    }

    get literalNames(): readonly string[] {
        return this.literals.map((literal) => literal.name);
    }

    get typeNames(): readonly string[] {
        return this.types.map((type) => type.name);
    }

    get classes(): readonly TStructTypeDto[] {
        return this.types.filter((type) => type.kind === 'class');
    }

    get storyClasses(): readonly TStructTypeDto[] {
        return this.classes.filter((type) => type.origin === 'story');
    }

    get builtInClasses(): readonly TStructTypeDto[] {
        return this.classes.filter((type) => type.origin !== 'story');
    }

    get storyTypes(): readonly TStructTypeDto[] {
        return this.types.filter((type) => type.kind === 'type' && type.origin === 'story');
    }

    get publicStoryTypes(): readonly TStructTypeDto[] {
        return this.storyTypes.filter((type) => type.owner === undefined);
    }

    get publicLiterals(): readonly TLiteralDto[] {
        return this.literals.filter((literal) => literal.owner === undefined);
    }

    privateOf(className: string): TPrivateMembers {
        return {
            types: this.types.filter((type) => type.owner === className),
            literals: this.literals.filter((literal) => literal.owner === className),
        };
    }

    get extendableTypes(): readonly TStructTypeDto[] {
        return this.types.filter((type) => type.kind === 'type' && type.origin === 'extendable');
    }

    get refTypeNames(): readonly string[] {
        return refTypeNamesOf(this.types);
    }

    literal(name: string): TLiteralDto | undefined {
        return this.literals.find((literal) => literal.name === name);
    }

    literalValues(name: string): readonly string[] {
        return this.literal(name)?.values ?? [];
    }

    structFields(name: string): readonly TFieldDesc[] {
        return this.structure ? structFieldsOf(this.structure, name) : [];
    }

    structNamesVisibleFrom(scope: TVisibilityScope): readonly string[] {
        return structNamesVisibleIn(this.types, scope);
    }

    literalsVisibleFrom(scope: TVisibilityScope): readonly TLiteralDto[] {
        return literalsVisibleIn(this.literals, scope);
    }

    type(name: string): TStructTypeDto | undefined {
        return this.types.find((type) => type.name === name);
    }

    // The entity's data type joins the world state as `Partial<…>`, so its fields are optional there.
    fieldsOf(typeName: string | null, dataType?: TDataTypeDto): TFieldDesc[] {
        const base = typeName ? (this.type(typeName)?.fields ?? []) : [];
        const keys = new Set(base.map((field) => field.key));
        const own = (dataType?.fields ?? [])
            .filter((field) => !keys.has(field.key))
            .map((field) => ({ ...field, optional: true }));
        return [...base, ...own];
    }

    userFieldsOf(typeName: string): TFieldDesc[] {
        return (this.type(typeName)?.fields ?? []).filter((field) => !field.locked);
    }

    refOptions(refName: string): readonly TOption[] {
        const target = refTarget(refName, this.structure ?? EMPTY_STRUCTURE);
        return target ? this.entities.optionsOf(target) : [];
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    async load() {
        const isLatest = this.latestLoad.next();
        this.loading = true;
        try {
            const structure = await this.api.getStructure({});
            runInAction(() => {
                if (!isLatest()) return;
                this.structure = structure;
                this.error = null;
                this.entities.ensureCatalogs(structure.types.flatMap((type) => type.catalog?.name ?? []));
            });
        } catch (e) {
            runInAction(() => {
                if (isLatest()) this.error = errorMessage(e);
            });
        } finally {
            runInAction(() => {
                if (isLatest()) this.loading = false;
            });
        }
    }

    async addLiteralValue(name: string, value: string): Promise<boolean> {
        this.writeError = null;
        const result = await this.mutate(
            () => this.api.addLiteralValue({ name }, { value }),
            (literal) => this.patch({ literals: replaceByName(this.literals, literal) })
        );
        if (result.status === 'ok' || result.status === 'exists') return true;
        runInAction(() => {
            this.writeError = failureMessage(result, `Could not add "${value}" to ${name}`);
        });
        return false;
    }

    dismissWriteError() {
        this.writeError = null;
    }

    createType(body: TCreateTypeBody): Promise<TWriteResult<TStructTypeDto>> {
        return this.mutate(
            () => this.api.createType({}, body),
            (type) => this.patch({ types: replaceByName(this.types, type) })
        );
    }

    updateType(name: string, body: TUpdateTypeBody): Promise<TWriteResult<TUpdateTypeDto>> {
        return this.mutate(
            () => this.api.updateType({ name }, body),
            ({ type }) => this.patch({ types: replaceByName(this.types, type) })
        );
    }

    deleteType(name: string, version: TVersion): Promise<TWriteResult<TOkDto>> {
        return this.mutate(
            () => this.api.deleteType({ name }, { version }),
            () => this.patch({ types: withoutName(this.types, name) })
        );
    }

    createLiteral(body: TCreateLiteralBody): Promise<TWriteResult<TLiteralDto>> {
        return this.mutate(
            () => this.api.createLiteral({}, body),
            (literal) => this.patch({ literals: replaceByName(this.literals, literal) })
        );
    }

    updateLiteral(name: string, body: TUpdateLiteralBody): Promise<TWriteResult<TLiteralDto>> {
        return this.mutate(
            () => this.api.updateLiteral({ name }, body),
            (literal) => this.patch({ literals: replaceByName(this.literals, literal) })
        );
    }

    deleteLiteral(name: string, version: TVersion): Promise<TWriteResult<TOkDto>> {
        return this.mutate(
            () => this.api.deleteLiteral({ name }, { version }),
            () => this.patch({ literals: withoutName(this.literals, name) })
        );
    }

    // the local patch shows the change at once; the reload brings the new structure version
    private async mutate<T>(call: () => Promise<T>, apply: (value: T) => void): Promise<TWriteResult<T>> {
        try {
            const value = await call();
            runInAction(() => apply(value));
            void this.load();
            return { status: 'ok', value };
        } catch (e) {
            if (e instanceof ApiError && e.code === 'exists') void this.load();
            return failureOf(e);
        }
    }

    private patch(change: Partial<Pick<TStructureDto, 'literals' | 'types'>>) {
        if (this.structure) this.structure = { ...this.structure, ...change };
    }
}
