import '@story/shared'; // installs the global `_`
import { describe, expect, it } from 'vitest';
import { catalogNameError, idError, idProblemMessage } from '../idMessages';

describe('idError', () => {
    it('follows the server rule', () => {
        expect(idError('my_chapter')).toBeNull();
        expect(idError('intro')).toBeNull();
        expect(idError('Hero')).toBe(idProblemMessage('format'));
        expect(idError('Intro')).toBe(idProblemMessage('format'));
        expect(idError('_temp')).toBe(idProblemMessage('format'));
        expect(idError('')).toBe(idProblemMessage('required'));
    });

    it('explains a dash on its own', () => {
        expect(idError('my-chapter')).toBe(idProblemMessage('dash'));
        expect(idProblemMessage('dash')).toContain('"-"');
    });
});

describe('catalogNameError', () => {
    it('accepts lower-case names without underscores', () => {
        expect(catalogNameError('races')).toBeNull();
        expect(catalogNameError('weapon_types')).toBe('A lower-case identifier, e.g. races');
        expect(catalogNameError('weapon-types')).toBe(idProblemMessage('dash'));
    });
});
