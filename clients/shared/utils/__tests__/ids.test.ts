import { describe, expect, it } from 'vitest';
import { CATALOG_NAME_RE, ID_RE, validateId } from '../src/ids';

describe('ID_RE', () => {
    it('accepts identifiers starting with a lower-case letter', () => {
        for (const id of ['hero', 'my_chapter', 'x_1Y', 'intro2']) expect(ID_RE.test(id)).toBe(true);
    });

    it('rejects upper-case or underscore starts, digits first, dashes and spaces', () => {
        for (const id of ['Hero', 'Intro', '_temp', '2cool', 'my-chapter', 'a b', '']) {
            expect(ID_RE.test(id)).toBe(false);
        }
    });
});

describe('CATALOG_NAME_RE', () => {
    it('is ID_RE without underscores', () => {
        expect(CATALOG_NAME_RE.test('races')).toBe(true);
        expect(CATALOG_NAME_RE.test('weaponTypes')).toBe(true);
        expect(CATALOG_NAME_RE.test('weapon_types')).toBe(false);
        expect(CATALOG_NAME_RE.test('Races')).toBe(false);
    });
});

describe('validateId', () => {
    it('names the problem', () => {
        expect(validateId('')).toBe('required');
        expect(validateId('my-chapter')).toBe('dash');
        expect(validateId('Hero')).toBe('format');
        expect(validateId('_temp')).toBe('format');
        expect(validateId('2cool')).toBe('format');
        expect(validateId('my_chapter')).toBeNull();
    });

    it('checks catalog names with their own pattern', () => {
        expect(validateId('weapon_types', CATALOG_NAME_RE)).toBe('format');
        expect(validateId('weaponTypes', CATALOG_NAME_RE)).toBeNull();
        expect(validateId('weapon-types', CATALOG_NAME_RE)).toBe('dash');
    });
});
