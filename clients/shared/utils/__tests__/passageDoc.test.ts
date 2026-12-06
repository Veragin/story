import { describe, expect, it } from 'vitest';
import { formatPassageDoc, parsePassageDoc, SPLIT_MARK, type TPassageDoc } from '../src/passageDoc';

describe('passage doc', () => {
    it.each<[string, TPassageDoc, string]>([
        ['nothing', { split: false, description: '' }, ''],
        ['the flag only', { split: true, description: '' }, SPLIT_MARK],
        ['a description only', { split: false, description: 'Thomas wanders.' }, 'Thomas wanders.'],
        ['both', { split: true, description: 'Thomas wanders.' }, '@split\nThomas wanders.'],
        [
            'a multi-line description',
            { split: true, description: 'Thomas wanders.\n\nHe meets the herbalist.' },
            '@split\nThomas wanders.\n\nHe meets the herbalist.',
        ],
    ])('round-trips %s', (_name, doc, text) => {
        expect(formatPassageDoc(doc)).toBe(text);
        expect(parsePassageDoc(text)).toEqual(doc);
    });

    it('trims the blank lines after the mark and tolerates spaces around it', () => {
        expect(parsePassageDoc('  @split \n\n \nThomas wanders.\n\nHe rests.')).toEqual({
            split: true,
            description: 'Thomas wanders.\n\nHe rests.',
        });
        expect(parsePassageDoc('@split\r\nThomas wanders.')).toEqual({ split: true, description: 'Thomas wanders.' });
    });

    it('reads the mark only on the first line', () => {
        expect(parsePassageDoc('Thomas wanders.\n@split')).toEqual({
            split: false,
            description: 'Thomas wanders.\n@split',
        });
        expect(parsePassageDoc('@splitting hairs')).toEqual({ split: false, description: '@splitting hairs' });
    });
});
