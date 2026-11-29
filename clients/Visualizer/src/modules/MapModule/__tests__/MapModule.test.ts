import '@story/shared';
import { describe, expect, it } from 'vitest';
import { createMockModules } from '../../../test-utils/mockModules';

describe('MapModule', () => {
    it('finds a missing map as null, creates it with version "" and deletes it with its version', async () => {
        const { modules } = createMockModules();
        const { map } = modules;
        expect(await map.find('village')).toBeNull();
        await expect(map.get('village')).rejects.toMatchObject({ isNotFound: true });

        const global = await map.get('global');
        const created = await map.save('village', '', { ...global, mapId: 'village', locations: {} });
        expect(created).toMatchObject({ mapId: 'village', locations: {} });
        expect(created.version).not.toBe('');
        await expect(map.save('village', '', created)).rejects.toMatchObject({ isStale: true });
        expect(await map.find('village')).toEqual(created);

        await expect(map.remove('village', '')).rejects.toMatchObject({ isStale: true });
        await map.remove('village', created.version);
        expect(await map.find('village')).toBeNull();
    });

    it("drops a deleted location's own map and its shape on the others", async () => {
        const { modules } = createMockModules();
        const { map, entities } = modules;
        const global = await map.get('global');
        expect(global.locations.village).toBeDefined();
        await map.save('village', '', { ...global, mapId: 'village', locations: {} });
        const village = await entities.fetch('locations', 'village');
        await entities.remove('locations', 'village', village.version);
        expect(await map.find('village')).toBeNull();
        const after = await map.get('global');
        expect(after.locations.village).toBeUndefined();
        expect(after.version).not.toBe(global.version);
    });
});
