import { describe, expect, it } from 'vitest';
import type { TBodyItemDto } from '@story/protocol';
import {
    addChoice,
    conditionOf,
    draftChoicesOf,
    EMPTY_CHOICE,
    hasCodeChoices,
    removeChoice,
    updateChoice,
} from '../PassageEditor/draftChoices';

const go = (to: string) => ({ text: `Go ${to}`, passageId: to });

const BODY: TBodyItemDto[] = [
    { condition: { code: 'true' }, text: 'Morning', links: [go('a'), go('b')] },
    { condition: { code: 's.hasKey' }, links: [go('c')] },
    { text: 'Only text' },
    { links: { code: 'links()' } },
];

describe('draftChoices', () => {
    it('flattens the choices of every item and names the condition of a conditional one', () => {
        expect(draftChoicesOf(BODY)).toEqual([
            { itemIndex: 0, linkIndex: 0, choice: go('a'), condition: null },
            { itemIndex: 0, linkIndex: 1, choice: go('b'), condition: null },
            { itemIndex: 1, linkIndex: 0, choice: go('c'), condition: 's.hasKey' },
        ]);
    });

    it('tells when some choices are code', () => {
        expect(hasCodeChoices(BODY)).toBe(true);
        expect(hasCodeChoices(BODY.slice(0, 3))).toBe(false);
    });

    it('treats a missing, blank or literal true condition as none', () => {
        expect(conditionOf({})).toBeNull();
        expect(conditionOf({ condition: { code: ' ' } })).toBeNull();
        expect(conditionOf({ condition: { code: 'true' } })).toBeNull();
        expect(conditionOf({ condition: { code: ' s.day > 1 ' } })).toBe('s.day > 1');
    });

    it('writes an edited choice back to its own item', () => {
        const next = updateChoice(BODY, { itemIndex: 1, linkIndex: 0 }, go('z'));
        expect(next[1]).toEqual({ condition: { code: 's.hasKey' }, links: [go('z')] });
        expect(next[0]).toBe(BODY[0]);
        expect(BODY[1]?.links).toEqual([go('c')]);
    });

    it('removes a choice from its item', () => {
        expect(removeChoice(BODY, { itemIndex: 0, linkIndex: 0 })[0]?.links).toEqual([go('b')]);
    });

    it('leaves code choices alone', () => {
        expect(updateChoice(BODY, { itemIndex: 3, linkIndex: 0 }, go('z'))).toBe(BODY);
        expect(removeChoice(BODY, { itemIndex: 3, linkIndex: 0 })).toBe(BODY);
    });

    it('adds a choice to the last unconditional item that is not code', () => {
        const next = addChoice(BODY);
        expect(next[2]).toEqual({ text: 'Only text', links: [EMPTY_CHOICE] });
        expect(next).toHaveLength(BODY.length);
    });

    it('adds a new unconditional item when every item is conditional or code', () => {
        const conditional: TBodyItemDto[] = [{ condition: { code: 'x' }, links: [go('a')] }];
        expect(addChoice(conditional)).toEqual([...conditional, { links: [EMPTY_CHOICE] }]);
        expect(addChoice([])).toEqual([{ links: [EMPTY_CHOICE] }]);
    });

    it('adds a given choice', () => {
        expect(addChoice([], go('d'))).toEqual([{ links: [go('d')] }]);
    });
});
