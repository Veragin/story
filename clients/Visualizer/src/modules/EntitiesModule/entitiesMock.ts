import {
    isEntityKind,
    isValueRecord,
    type TCharacterDto,
    type TEntityDto,
    type TEntityDtoByKind,
    type TEntityKind,
    type TItemDto,
    type TLocationDto,
    type TNpcDto,
    type TValueRecord,
    type TVersion,
} from '@story/protocol';
import type { TMockContext } from '../../core/mock/mockContext';
import { isEntityDto } from '../../domain/dtoGuards';
import { clone, fail, notFound, type TSeed } from '../../core/mock/mockHelpers';
import type { TMockHolder } from '../StructureModule/mockInstances';
import type { TStructureMock } from '../StructureModule/structureMock';
import type { TEntitiesApi } from './entitiesApi';

export type TEntitiesSeed = {
    characters: TSeed<TCharacterDto>[];
    npcs: TSeed<TNpcDto>[];
    locations: TSeed<TLocationDto>[];
    items: TSeed<TItemDto>[];
};

type TEntitiesMockOptions = {
    structure: Pick<TStructureMock, 'catalogRoutes' | 'referencesTo' | 'userDefaults'>;
    onLocationDeleted: (locationId: string) => void;
};

type TEntityMaps = { [K in TEntityKind]: Map<string, TEntityDtoByKind[K]> };

const ENTITY_REF_NAMES: Record<TEntityKind, string> = {
    characters: 'Character',
    npcs: 'Npc',
    locations: 'Location',
    items: 'TItem',
};

const emptyMaps = (): TEntityMaps => ({
    characters: new Map(),
    npcs: new Map(),
    locations: new Map(),
    items: new Map(),
});

export const createEntitiesMock = (ctx: TMockContext, { structure, onLocationDeleted }: TEntitiesMockOptions) => {
    let entities = emptyMaps();

    const put = (entity: TEntityDto) => {
        switch (entity.kind) {
            case 'characters':
                return void entities.characters.set(entity.id, entity);
            case 'npcs':
                return void entities.npcs.set(entity.id, entity);
            case 'locations':
                return void entities.locations.set(entity.id, entity);
            case 'items':
                return void entities.items.set(entity.id, entity);
        }
    };

    const list = <K extends TEntityKind>(kind: K): TEntityDtoByKind[K][] => [...entities[kind].values()];

    const find = <K extends TEntityKind>(kind: K, id: string): TEntityDtoByKind[K] | undefined =>
        entities[kind].get(id);

    const get = <K extends TEntityKind>(kind: K, id: string): TEntityDtoByKind[K] =>
        find(kind, id) ?? notFound(`${kind}/${id} "${id}"`);

    const entityDto = (value: unknown): TEntityDto =>
        isEntityDto(value) ? value : fail(500, { error: 'internal', message: 'The mock built an invalid entity' });

    const writeEntity = (kind: TEntityKind, id: string, patch: Record<string, unknown>) => {
        const current = entities[kind].get(id);
        if (!current) return;
        const next = entityDto({ ...current, ...patch, version: ctx.nextVersion() });
        put(next);
        ctx.emit({ kind: 'entity', id: `${kind}/${id}`, version: next.version, op: 'updated' });
    };

    const entityHolder = (
        e: TEntityDto,
        typeName: string,
        path: string,
        values: TValueRecord,
        write: (values: TValueRecord) => Record<string, unknown>,
        openProps = false
    ): TMockHolder => ({
        typeName,
        file: e.file,
        resource: { kind: 'entity', id: `${e.kind}/${e.id}` },
        path,
        values,
        openProps,
        write: (next) => writeEntity(e.kind, e.id, write(next)),
    });

    const initHolder = (e: TCharacterDto | TNpcDto, typeName: string): TMockHolder[] =>
        isValueRecord(e.init) ? [entityHolder(e, typeName, 'init', e.init, (init) => ({ init }))] : [];

    const userFieldsHolder = (e: TEntityDto, typeName: string): TMockHolder =>
        entityHolder(e, typeName, '', ('userFields' in e && e.userFields) || {}, (userFields) => ({ userFields }));

    const locationHolder = (e: TLocationDto): TMockHolder =>
        entityHolder(
            e,
            'Location',
            '',
            { ...e.userFields, ...(Array.isArray(e.sublocations) ? { sublocations: e.sublocations } : {}) },
            ({ sublocations, ...userFields }) => ({ userFields, sublocations })
        );

    const itemHolder = (e: TItemDto): TMockHolder =>
        entityHolder(
            e,
            'TItemInfo',
            '',
            { name: e.name, type: e.type, ...e.props },
            ({ name, type, ...props }) => ({ name, type, props }),
            true
        );

    const holders = (): TMockHolder[] => [
        ...list('characters').flatMap((e) => [userFieldsHolder(e, 'Character'), ...initHolder(e, 'TCharacterData')]),
        ...list('npcs').flatMap((e) => [userFieldsHolder(e, 'Npc'), ...initHolder(e, 'TNpcData')]),
        ...list('locations').map(locationHolder),
        ...list('items').map(itemHolder),
    ];

    const deletePlan = (kind: TEntityKind, id: string) => {
        const remaining = [...entities[kind].keys()].filter((key) => key !== id);
        return structure.referencesTo(ENTITY_REF_NAMES[kind], id, remaining, `${kind}/${id}`);
    };

    const routes: TEntitiesApi = {
        listEntities: ({ kind }) => ctx.reply(() => ({ kind, entities: list(kind) })),
        createEntity: ({ kind }, body) =>
            ctx.write('createEntity', () => {
                if (entities[kind].has(body.id)) fail(409, { error: 'exists', message: `${kind}/${body.id} exists` });
                const base = { kind, id: body.id, version: ctx.nextVersion(), file: `data/${kind}/${body.id}.ts` };
                const defaults: Record<TEntityKind, object> = {
                    characters: { name: body.id, init: { health: 100, inventory: [] } },
                    npcs: {
                        name: body.id,
                        description: '',
                        init: { inventory: [], location: undefined, isDead: false },
                    },
                    locations: { name: body.id, description: '', localCharacters: [], init: {} },
                    items: { name: body.id, type: 'value', source: 'itemInfo' },
                };
                const given = (value: unknown) => (isValueRecord(value) ? value : {});
                // as on the server: defaults for the author's required fields
                const own =
                    kind === 'items'
                        ? { props: { ...structure.userDefaults('TItemInfo'), ...given('props' in body && body.props) } }
                        : {
                              userFields: {
                                  ...structure.userDefaults(ENTITY_REF_NAMES[kind]),
                                  ...given('userFields' in body && body.userFields),
                              },
                          };
                const entity = entityDto({ ...defaults[kind], ...body, ...own, ...base });
                put(entity);
                ctx.emit({ kind: 'entity', id: `${kind}/${body.id}`, version: entity.version, op: 'created' });
                return entity;
            }),
        getEntity: ({ kind, id }) => ctx.reply(() => get(kind, id)),
        updateEntity: ({ kind, id }, { version, ...patch }) =>
            ctx.write('updateEntity', () => {
                const current = get(kind, id);
                ctx.checkVersion(current, version);
                const next = entityDto({ ...current, ...patch, version: ctx.nextVersion() });
                // as on the server: `null` removes an optional field, user fields are merged per key
                const record: Record<string, unknown> = next;
                for (const [key, value] of Object.entries(patch)) {
                    if (value === null) delete record[key];
                }
                if ('userFields' in patch && typeof patch.userFields === 'object' && patch.userFields) {
                    const merged = { ...('userFields' in current ? current.userFields : {}), ...patch.userFields };
                    record.userFields = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== null));
                }
                put(next);
                ctx.emit({ kind: 'entity', id: `${kind}/${id}`, version: next.version, op: 'updated' });
                return next;
            }),
        deleteEntity: ({ kind, id }, { version }) =>
            ctx.write('deleteEntity', () => {
                ctx.checkVersion(get(kind, id), version);
                const plan = deletePlan(kind, id);
                if (plan.blocking.length > 0) fail(409, { error: 'referenced', references: plan.blocking });
                entities[kind].delete(id);
                if (kind === 'locations') onLocationDeleted(id);
                ctx.emit({ kind: 'entity', id: `${kind}/${id}`, version: null, op: 'deleted' });
                plan.apply();
                return { ok: true as const, cleared: plan.cleared };
            }),
        getEntityReferences: ({ kind, id }) =>
            ctx.reply(() => {
                get(kind, id);
                const { cleared, blocking } = deletePlan(kind, id);
                return { cleared, blocking };
            }),
        ...structure.catalogRoutes,
    };

    const load = (seed: TEntitiesSeed) => {
        entities = emptyMaps();
        const versioned = <T>(x: T) => ({ ...clone(x), version: ctx.nextVersion() });
        seed.characters.forEach((e) => put(versioned(e)));
        seed.npcs.forEach((e) => put(versioned(e)));
        seed.locations.forEach((e) => put(versioned(e)));
        seed.items.forEach((e) => put(versioned(e)));
    };

    // `null` when the entity is unknown
    const bump = (eventId: string): TVersion | null => {
        const [kind, id] = eventId.split('/');
        const entity = isEntityKind(kind) ? entities[kind].get(id) : undefined;
        if (!entity) return null;
        entity.version = ctx.nextVersion();
        return entity.version;
    };

    return {
        routes,
        load,
        list,
        find,
        ids: (kind: TEntityKind) => [...entities[kind].keys()],
        holders,
        bump,
    };
};

export type TEntitiesMock = ReturnType<typeof createEntitiesMock>;
