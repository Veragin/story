import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settle, startMockModules, type TStartedMockModules } from '../../../test-utils/mockModules';

describe('EntitiesModule', () => {
    let mock: TStartedMockModules;

    beforeEach(async () => {
        mock = startMockModules();
        await settle();
    });

    afterEach(() => mock.release());

    it('fetches the entities of one kind, typed by the kind', async () => {
        const { entities } = mock;
        const locations = await entities.fetchList('locations');
        expect(locations.map((l) => l.id)).toEqual(['village', 'kingdom']);
        expect((await entities.fetch('locations', 'village')).localCharacters).toEqual(expect.any(Array));
        await expect(entities.fetch('locations', 'nowhere')).rejects.toMatchObject({ status: 404 });
    });

    it('keeps a loaded list and the project current on create and remove', async () => {
        const { entities } = mock;
        await entities.loadList('npcs');
        const created = await entities.create('npcs', { id: 'baker', name: 'Baker' });
        expect(created.kind).toBe('npcs');
        expect(entities.idsOf('npcs')).toContain('baker');
        await settle();
        expect(entities.project?.npcs.map((n) => n.id)).toContain('baker');

        await entities.remove('npcs', 'baker', created.version);
        await settle();
        expect(entities.idsOf('npcs')).not.toContain('baker');
        expect(entities.project?.npcs.map((n) => n.id)).not.toContain('baker');
    });

    it('serves the catalog entries through the same slice', async () => {
        const { entities } = mock;
        await entities.loadCatalog('races');
        expect(entities.optionsOf({ source: 'catalog', catalog: 'races' })).toEqual([
            { id: 'elf', label: 'Elf' },
            { id: 'dwarf', label: 'Dwarf' },
        ]);
        const elf = await entities.fetchCatalogEntry('races', 'elf');
        await entities.updateCatalogEntry('races', 'elf', {
            version: elf.version,
            values: { ...elf.values, name: 'High elf' },
        });
        expect(entities.catalogOf('races').find((e) => e.id === 'elf')?.values.name).toBe('High elf');
    });
});
