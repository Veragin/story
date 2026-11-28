import '@story/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TUpdateEntityBody } from '@story/protocol';
import { createMockBackend, type TMockBackend } from '../../../app/mockBackend';
import { mockProjectReads, mockChapterModule } from '../../../test-utils/mockModules';
import { entityOfKind } from '../../../test-utils/narrow';
import { EntitiesModule } from '../../../modules/EntitiesModule/EntitiesModule';
import { CatalogFormStore } from '../CatalogFormStore';
import { StoryEvents } from '../../../core/events/StoryEvents';

const flush = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

describe('CatalogFormStore', () => {
    let api: TMockBackend;
    let entities: EntitiesModule;
    let store: CatalogFormStore;
    let release: () => void;

    beforeEach(() => {
        sessionStorage.clear();
        const events = new StoryEvents({ createEventSource: undefined });
        api = createMockBackend({ events });
        entities = new EntitiesModule({
            api: api.apis.entities,
            story: mockProjectReads(api),
            chapters: mockChapterModule(api),
            events,
        });
        store = new CatalogFormStore({ entities, events });
        release = store.start();
    });

    afterEach(() => release());

    it('lists a catalog, edits an entry and saves the whole values', async () => {
        await store.show('races', 'elf');
        await flush();
        expect(store.list.map((e) => e.id)).toEqual(['elf', 'dwarf']);
        expect(store.resource.draft).toEqual({ name: 'Elf', strength: 3 });

        store.setValues({ name: 'High elf', strength: 4 });
        expect(store.resource.dirty).toBe(true);
        expect(await store.resource.save()).toBe(true);
        expect((await api.apis.entities.getCatalogEntry({ name: 'races', id: 'elf' })).values).toEqual({
            name: 'High elf',
            strength: 4,
        });
        expect(store.list.find((e) => e.id === 'elf')?.values.name).toBe('High elf');
        await flush();
        expect(store.resource.stale).toBeNull();
    });

    it('shows a value that does not fit as diagnostics', async () => {
        await store.show('races', 'dwarf');
        store.setValues({ name: 'Dwarf' });
        expect(await store.resource.save()).toBe(false);
        expect(store.resource.diagnostics.map((d) => d.field)).toEqual(['values.strength']);
    });

    it('goes stale on an external change of the open entry', async () => {
        await store.show('races', 'elf');
        store.setValues({ name: 'Mine', strength: 3 });
        const version = store.resource.base?.version ?? '';
        await api.apis.entities.updateCatalogEntry(
            { name: 'races', id: 'elf' },
            { version, values: { name: 'Theirs', strength: 3 } }
        );
        api.simulateExternalChange('catalog', 'races/elf');
        await flush();
        expect(store.resource.stale?.current?.values.name).toBe('Theirs');
    });

    it('deletes an entry, clearing the values that pointed at it', async () => {
        const structure = await api.apis.structure.getStructure({});
        const character = structure.types.find((t) => t.name === 'Character');
        await api.apis.structure.updateType(
            { name: 'Character' },
            {
                version: character?.version ?? '',
                fields: [{ key: 'race', type: { t: 'ref', name: 'Race' }, optional: true }],
            }
        );
        const thomas = await api.apis.entities.getEntity({ kind: 'characters', id: 'thomas' });
        const elf: TUpdateEntityBody<'characters'> = { version: thomas.version, userFields: { race: 'elf' } };
        await api.apis.entities.updateEntity({ kind: 'characters', id: 'thomas' }, elf);

        await store.show('races', 'elf');
        expect(await entities.catalogDeleteReferences('races', 'elf')).toMatchObject({
            cleared: [
                { resource: { kind: 'entity', id: 'characters/thomas' }, path: 'race', change: { op: 'removed' } },
            ],
            blocking: [],
        });
        expect(await store.remove()).toBe(true);
        expect(store.selectedId).toBeNull();
        expect(store.resource.cleared?.map((c) => c.path)).toEqual(['race']);
        expect(
            entityOfKind('characters', await api.apis.entities.getEntity({ kind: 'characters', id: 'thomas' }))
                .userFields
        ).toEqual({});
        expect(store.list.map((e) => e.id)).toEqual(['dwarf']);
    });

    it('sets a required reference to the first remaining id, and refuses when none is left', async () => {
        const structure = await api.apis.structure.getStructure({});
        const character = structure.types.find((t) => t.name === 'Character');
        await api.apis.structure.updateType(
            { name: 'Character' },
            {
                version: character?.version ?? '',
                fields: [{ key: 'race', type: { t: 'ref', name: 'Race' }, optional: false }],
            }
        );
        expect(
            entityOfKind('characters', await api.apis.entities.getEntity({ kind: 'characters', id: 'thomas' }))
                .userFields
        ).toEqual({ race: 'elf' });

        await store.show('races', 'elf');
        expect(await store.remove()).toBe(true);
        expect(store.resource.cleared?.[0]?.change).toEqual({ op: 'set', value: 'dwarf' });

        await store.show('races', 'dwarf');
        expect(await store.remove()).toBe(false);
        expect(store.resource.references?.map((r) => r.file)).toContain('data/characters/thomas.ts');
    });

    it('keeps its draft only on the route of the same entry', async () => {
        await store.show('races', 'elf');
        expect(store.keeps({ page: 'catalog', catalog: 'races', id: 'elf' })).toBe(true);
        expect(store.keeps({ page: 'catalog', catalog: 'races', id: 'dwarf' })).toBe(false);
        expect(store.keeps({ page: 'catalog', catalog: 'races' })).toBe(false);
        expect(store.keeps({ page: 'entities' })).toBe(false);
    });

    it('remembers the last entry per catalog for the next page visit', async () => {
        await store.show('races', 'dwarf');
        expect(new CatalogFormStore({ entities }).lastIdOf('races')).toBe('dwarf');
        expect(await store.remove()).toBe(true);
        expect(new CatalogFormStore({ entities }).lastIdOf('races')).toBeUndefined();
    });
});
