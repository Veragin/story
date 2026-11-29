import {
    isValueRecord,
    type TCreateEntityBody,
    type TEntityDto,
    type TEntityKind,
    type TItemSource,
    type TUpdateEntityBody,
} from '@story/protocol';
import { capitalize, deepEqual } from '@story/shared';

export const ENTITY_KINDS: { kind: TEntityKind; label: () => string }[] = [
    { kind: 'characters', label: () => _('Characters') },
    { kind: 'locations', label: () => _('Locations') },
    { kind: 'npcs', label: () => _('NPCs') },
    { kind: 'items', label: () => _('Items') },
];

export const entityKindLabel = (kind: TEntityKind): string =>
    ENTITY_KINDS.find((k) => k.kind === kind)?.label() ?? capitalize(kind);

const SERVER_FIELDS = ['version', 'file', 'line', 'exportName', 'kind', 'id'] as const;

const isServerField = (key: string) => SERVER_FIELDS.some((field) => field === key);

// case-insensitive because npc files are `<Id>.ts`
export const isEntityIdTaken = (id: string, existing: readonly string[]): boolean =>
    existing.some((e) => e.toLowerCase() === id.toLowerCase());

export const itemSourceForType = (type: string): TItemSource =>
    type === 'food' ? 'foodInfo' : type === 'tool' ? 'toolInfo' : 'itemInfo';

export type TCreateForm = {
    id: string;
    name: string;
    description: string;
    type: string;
};

export const buildCreateBody = (kind: TEntityKind, form: TCreateForm): TCreateEntityBody => {
    const id = form.id.trim();
    const name = form.name.trim() || id;
    switch (kind) {
        case 'characters': {
            const body: TCreateEntityBody<'characters'> = form.description.trim()
                ? { id, name, description: form.description }
                : { id, name };
            return body;
        }
        case 'npcs':
        case 'locations': {
            const body: TCreateEntityBody<'npcs' | 'locations'> = { id, name, description: form.description };
            return body;
        }
        case 'items': {
            const body: TCreateEntityBody<'items'> = {
                id,
                name,
                type: form.type,
                source: itemSourceForType(form.type),
            };
            return body;
        }
    }
};

export const createFields = (kind: TEntityKind) => ({
    description:
        kind === 'items' ? ('none' as const) : kind === 'characters' ? ('optional' as const) : ('required' as const),
    type: kind === 'items',
});

export type TEntityFields = Omit<TUpdateEntityBody, 'version'>;

// `null` asks the server to remove an optional field; user fields are sent merged, so per key
const removalsOf = (base: unknown, draft: unknown): Record<string, null> =>
    isValueRecord(base)
        ? Object.fromEntries(
              Object.keys(base)
                  .filter((key) => !isValueRecord(draft) || draft[key] === undefined)
                  .map((key) => [key, null])
          )
        : {};

const changedValue = (key: string, base: unknown, draft: unknown): unknown => {
    if (draft === undefined) return null;
    if (key === 'userFields' && isValueRecord(draft)) return { ...removalsOf(base, draft), ...draft };
    return draft;
};

export const diffEditable = (base: TEntityDto, draft: TEntityDto): TEntityFields => {
    const b = new Map(Object.entries(base));
    const d = new Map(Object.entries(draft));
    return Object.fromEntries(
        [...new Set([...b.keys(), ...d.keys()])]
            .filter((key) => !isServerField(key) && !deepEqual(b.get(key), d.get(key)))
            .map((key) => [key, changedValue(key, b.get(key), d.get(key))])
    );
};

export const editableOf = (entity: TEntityDto): TEntityFields =>
    Object.fromEntries(Object.entries(entity).filter(([key]) => !isServerField(key)));

export const withFields = (entity: TEntityDto, patch: Record<string, unknown>): TEntityDto => ({ ...entity, ...patch });

export const ENTITY_TYPE_NAMES = {
    characters: { entity: 'Character', data: 'TCharacterData' },
    npcs: { entity: 'Npc', data: 'TNpcData' },
    locations: { entity: 'Location', data: null },
    items: { entity: 'TItemInfo', data: null },
} as const satisfies Record<TEntityKind, { entity: string; data: string | null }>;

export const ITEM_FIELDS: readonly string[] = ['name', 'type'];
