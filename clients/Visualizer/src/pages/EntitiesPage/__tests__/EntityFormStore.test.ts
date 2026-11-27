// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TCharacterDto, TEntityDto, TItemDto, TNpcDto, TUpdateEntityBody } from '@story/protocol';
import { createMockBackend, type TMockBackend } from '../../../app/mockBackend';
import { ApiError } from '../../../core/http/ApiError';
import { mockProjectReads, mockChapterModule } from '../../../test-utils/mockModules';
import { EntitiesModule } from '../../../modules/EntitiesModule/EntitiesModule';
import { EntityFormStore } from '../EntityFormStore';
import { StoryEvents } from '../../../core/events/StoryEvents';

const flush = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

describe('EntityFormStore', () => {
    let events: StoryEvents;
    let api: TMockBackend;
    let entities: EntitiesModule;
    let store: EntityFormStore;
    let release: () => void;

    beforeEach(() => {
        sessionStorage.clear();
        events = new StoryEvents({ createEventSource: undefined });
        api = createMockBackend({ events });
        entities = new EntitiesModule({
            api: api.apis.entities,
            story: mockProjectReads(api),
            chapters: mockChapterModule(api),
            events,
        });
        store = new EntityFormStore({ entities, events });
        release = store.start();
    });

    afterEach(() => release());

    it('lists a kind and selects an entity', async () => {
        await store.show('characters');
        expect(store.list.map((e) => e.id)).toEqual(['thomas', 'annie']);
        expect(store.resource.draft).toBeNull();

        await store.show('characters', 'thomas');
        expect(store.selectedId).toBe('thomas');
        expect(store.resource.draft?.id).toBe('thomas');
        expect(store.resource.dirty).toBe(false);

        await store.show('items', 'bow');
        expect(store.list.map((e) => e.id)).toContain('berries');
        expect((store.resource.draft as TItemDto).source).toBe('itemInfo');
    });

    it('marks an unknown id as not found', async () => {
        await store.show('npcs', 'nobody');
        expect(store.loader.notFound).toBe(true);
        expect(store.resource.draft).toBeNull();
    });

    it('edits and saves only the changed fields', async () => {
        await store.show('characters', 'thomas');
        const before = store.resource.base!.version;
        store.setField('name', 'Tom');
        store.setField('init', { ...(store.resource.draft as TCharacterDto).init, health: 50 });
        expect(store.resource.dirty).toBe(true);
        expect(Object.keys(store.changes).sort()).toEqual(['init', 'name']);

        expect(await store.resource.save()).toBe(true);
        expect(store.resource.dirty).toBe(false);
        expect(store.resource.base!.version).not.toBe(before);
        const onServer = (await api.apis.entities.getEntity({ kind: 'characters', id: 'thomas' })) as TCharacterDto;
        expect(onServer.name).toBe('Tom');
        expect((onServer.init as Record<string, unknown>).health).toBe(50);
        expect(store.list.find((e) => e.id === 'thomas')).toMatchObject({ name: 'Tom' });

        // the own save's echo event does not turn into a stale notice
        await flush();
        expect(store.resource.stale).toBeNull();
    });

    it('refetches a clean form in place on an external change', async () => {
        await store.show('npcs', 'franta');
        await api.apis.entities.updateEntity(
            { kind: 'npcs', id: 'franta' },
            { version: store.resource.base!.version, name: 'František' }
        );
        // the mock marks its own writes as saved; pretend the author edited the file by hand
        api.simulateExternalChange('entity', 'npcs/franta');
        await flush();
        expect(store.resource.stale).toBeNull();
        expect((store.resource.draft as TEntityDto & { name: string }).name).toBe('František');
    });

    it('keeps unsaved input on an external change and offers reload / keep mine', async () => {
        await store.show('npcs', 'franta');
        store.setField('description', 'mine');
        await api.apis.entities.updateEntity(
            { kind: 'npcs', id: 'franta' },
            { version: store.resource.base!.version, name: 'František' }
        );
        api.simulateExternalChange('entity', 'npcs/franta');
        await flush();
        expect(store.resource.stale?.current?.id).toBe('franta');
        expect((store.resource.draft as { description: string }).description).toBe('mine');

        expect(await store.resource.keepMine()).toBe(true);
        expect(store.resource.stale).toBeNull();
        const onServer = await api.apis.entities.getEntity({ kind: 'npcs', id: 'franta' });
        expect(onServer).toMatchObject({ name: 'František', description: 'mine' });
    });

    it('rebases without a conflict when only the file around the entity changed', async () => {
        await store.show('items', 'bow');
        store.setField('name', 'Longbow');
        api.simulateExternalChange('entity', 'items/bow');
        await flush();
        expect(store.resource.stale).toBeNull();
        expect((store.resource.draft as TItemDto).name).toBe('Longbow');

        release(); // the next change is only found by the save itself
        api.simulateExternalChange('entity', 'items/bow');
        await flush();
        expect(await store.resource.save()).toBe(true);
        expect(((await api.apis.entities.getEntity({ kind: 'items', id: 'bow' })) as TItemDto).name).toBe('Longbow');
    });

    it('handles 409 stale on save; reload takes the version on disk', async () => {
        await store.show('locations', 'village');
        const version = store.resource.base!.version;
        release(); // no live refresh: the conflict is found by the save itself
        await api.apis.entities.updateEntity({ kind: 'locations', id: 'village' }, { version, name: 'Theirs' });
        store.setField('name', 'Mine');

        expect(await store.resource.save()).toBe(false);
        expect(store.resource.stale?.current).toMatchObject({ name: 'Theirs' });
        expect((store.resource.draft as { name: string }).name).toBe('Mine');

        store.resource.reload();
        expect(store.resource.stale).toBeNull();
        expect(store.resource.dirty).toBe(false);
        expect((store.resource.draft as { name: string }).name).toBe('Theirs');
    });

    it('shows 422 diagnostics', async () => {
        await store.show('characters', 'annie');
        const diagnostics = [
            { file: 'data/characters/annie.ts', line: 3, column: 5, message: 'bad', field: 'init.health' },
        ];
        api.apis.entities.updateEntity = () => Promise.reject(new ApiError(422, { error: 'invalid', diagnostics }));
        store.setField('init', { code: 'nope(' });
        expect(await store.resource.save()).toBe(false);
        expect(store.resource.diagnostics).toEqual(diagnostics);
        expect(store.fieldDiagnostics('init')).toHaveLength(1);
        expect(store.resource.dirty).toBe(true);
    });

    it('creates an entity', async () => {
        await store.show('characters');
        const created = await entities.create('characters', { id: 'bob', name: 'Bob' });
        expect(created.id).toBe('bob');
        expect(store.list.map((e) => e.id)).toContain('bob');
        await store.show('characters', 'bob');
        expect((store.resource.draft as TCharacterDto).name).toBe('Bob');
        await expect(entities.create('characters', { id: 'bob', name: 'Bob' })).rejects.toMatchObject({
            status: 409,
        });
    });

    it('deletes an entity', async () => {
        await store.show('npcs', 'nobleMan');
        expect(await store.remove()).toBe(true);
        expect(store.selectedId).toBeNull();
        expect(store.list.map((e) => e.id)).not.toContain('nobleMan');
        await expect(api.apis.entities.getEntity({ kind: 'npcs', id: 'nobleMan' })).rejects.toMatchObject({
            status: 404,
        });
    });

    it('deletes a location, clearing the values that pointed at it', async () => {
        await store.show('locations', 'village');
        expect(await store.remove()).toBe(true);
        expect(store.resource.cleared?.map((c) => `${c.resource.id} ${c.path}`)).toEqual(
            expect.arrayContaining(['characters/thomas init.location', 'npcs/franta init.location', 'village location'])
        );
        expect(store.resource.cleared?.find((c) => c.resource.id === 'npcs/franta')?.change).toEqual({
            op: 'set',
            value: null,
        });
        expect((await api.apis.chapter.getChapter({ chapterId: 'village' })).location).toBe('kingdom');
        await store.show('locations');
        expect(store.resource.cleared).not.toBeNull();
    });

    it('refuses to delete a referenced entity and lists the references', async () => {
        const references = [{ file: 'data/characters/thomas.ts', line: 10, text: "inventory: [{ id: 'bow' }]" }];
        api.apis.entities.deleteEntity = () => Promise.reject(new ApiError(409, { error: 'referenced', references }));
        await store.show('items', 'bow');
        expect(await store.remove()).toBe(false);
        expect(store.resource.references).toEqual(references);
        expect(store.selectedId).toBe('bow');
        expect(store.list.map((e) => e.id)).toContain('bow');
    });

    it('keeps the selection and unsaved input across a reload (ui-state)', async () => {
        await store.show('characters', 'annie');
        store.setField('name', 'Anna');
        release();

        const again = new EntityFormStore({ entities, events });
        expect(again.kind).toBe('characters');
        expect(again.lastIdOf('characters')).toBe('annie');
        await again.show('characters', 'annie');
        expect((again.resource.draft as TCharacterDto).name).toBe('Anna');
        expect(again.resource.dirty).toBe(true);
        expect(again.resource.stale).toBeNull();
    });

    it('rebases a restored draft over a newer version that changed other fields', async () => {
        await store.show('npcs', 'franta');
        const version = store.resource.base!.version;
        store.setField('name', 'Anna');
        release();
        const theirs: TUpdateEntityBody<'npcs'> = { version, description: 'Theirs' };
        await api.apis.entities.updateEntity({ kind: 'npcs', id: 'franta' }, theirs);
        await flush();

        const again = new EntityFormStore({ entities, events });
        await again.show('npcs', 'franta');
        expect((again.resource.draft as TNpcDto).name).toBe('Anna');
        expect((again.resource.draft as TNpcDto).description).toBe('Theirs');
        expect(again.resource.restored).toBe(true);
        expect(again.resource.stale).toBeNull();
    });

    it('restores a draft with the stale notice when the same field changed on the server', async () => {
        await store.show('npcs', 'franta');
        const version = store.resource.base!.version;
        store.setField('name', 'Anna');
        release();
        await api.apis.entities.updateEntity({ kind: 'npcs', id: 'franta' }, { version, name: 'Ann' });
        await flush();

        const again = new EntityFormStore({ entities, events });
        await again.show('npcs', 'franta');
        expect((again.resource.draft as TNpcDto).name).toBe('Anna');
        expect(again.resource.stale?.current).toMatchObject({ id: 'franta', name: 'Ann' });
    });

    it('keeps its draft only on the route of the same entity', async () => {
        await store.show('characters', 'annie');
        expect(store.keeps({ page: 'entities' })).toBe(true);
        expect(store.keeps({ page: 'entities', kind: 'characters', id: 'annie' })).toBe(true);
        expect(store.keeps({ page: 'entities', kind: 'characters', id: 'thomas' })).toBe(false);
        expect(store.keeps({ page: 'entities', kind: 'characters' })).toBe(false);
        expect(store.keeps({ page: 'map' })).toBe(false);
    });

    it('offers to re-create an entity deleted on disk', async () => {
        await store.show('characters', 'thomas');
        store.setField('name', 'Tommy');
        await api.apis.entities.deleteEntity(
            { kind: 'characters', id: 'thomas' },
            { version: store.resource.base!.version }
        );
        await flush();
        expect(store.resource.stale).toEqual({ current: null });
        expect(await store.resource.keepMine()).toBe(true);
        expect(((await api.apis.entities.getEntity({ kind: 'characters', id: 'thomas' })) as TCharacterDto).name).toBe(
            'Tommy'
        );
    });
});
