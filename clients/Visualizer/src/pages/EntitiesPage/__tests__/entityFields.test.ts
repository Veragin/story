import { describe, expect, it } from 'vitest';
import { buildCreateBody, diffEditable, isEntityIdTaken, itemSourceForType } from '../entityFields';
import type { TLocationDto } from '@story/protocol';

describe('entityFields', () => {
    it('compares ids case-insensitively, as npc file names do', () => {
        expect(isEntityIdTaken('thomaS', ['thomas'])).toBe(true);
        expect(isEntityIdTaken('thomas2', ['thomas'])).toBe(false);
    });

    it('places items by type', () => {
        expect(itemSourceForType('food')).toBe('foodInfo');
        expect(itemSourceForType('tool')).toBe('toolInfo');
        expect(itemSourceForType('weapon')).toBe('itemInfo');
        expect(itemSourceForType('gem')).toBe('itemInfo');
        expect(buildCreateBody('items', { id: 'apple', name: '', description: '', type: 'food' })).toEqual({
            id: 'apple',
            name: 'apple',
            type: 'food',
            source: 'foodInfo',
        });
    });

    it('diffs only editable fields', () => {
        const a: TLocationDto = {
            kind: 'locations',
            id: 'x',
            version: '1',
            file: 'f',
            name: 'A',
            description: '',
            localCharacters: [],
            init: { a: 1, b: [1] },
        };
        const b: TLocationDto = { ...a, version: '2', init: { b: [1], a: 1 } };
        expect(diffEditable(a, b)).toEqual({});
        const c: TLocationDto = { ...a, name: 'B' };
        expect(diffEditable(a, c)).toEqual({ name: 'B' });
        const d: TLocationDto = { ...a, mapId: 'global', userFields: { energy: 1, nickname: 'x' } };
        const e: TLocationDto = { ...a, userFields: { energy: 2 } };
        expect(diffEditable(d, e)).toEqual({
            mapId: null,
            userFields: { energy: 2, nickname: null },
        });
    });
});
