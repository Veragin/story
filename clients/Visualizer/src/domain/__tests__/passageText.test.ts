import { describe, expect, it } from 'vitest';
import { displayText, extractEdges } from '../passageText';

describe('displayText', () => {
    it('falls back for empty or non-string values', () => {
        expect(displayText('Hero', 'x')).toBe('Hero');
        expect(displayText('', 'x')).toBe('x');
        expect(displayText(undefined, 'x')).toBe('x');
    });
});

describe('extractEdges', () => {
    it('finds passage ids inside code fields as conditional edges', () => {
        const edges = extractEdges([
            {
                passageId: 'c-a-x',
                chapterId: 'c',
                characterId: 'a',
                localId: 'x',
                version: 'v',
                file: 'f',
                params: ['s'],
                docComment: '',
                isReady: false,
                split: false,
                type: 'screen',
                title: 'X',
                image: '',
                body: [{ links: { code: "s.ok ? [{ text: 'a', passageId: 'c-a-y' }] : []" } }],
            },
        ]);
        expect(edges).toEqual([{ from: 'c-a-x', to: 'c-a-y', kind: 'link', conditional: true, resolved: false }]);
    });

    it('finds the targets of a redirect passage as redirect edges', () => {
        const edges = extractEdges([
            {
                passageId: 'c-a-x',
                chapterId: 'c',
                characterId: 'a',
                localId: 'x',
                version: 'v',
                file: 'f',
                params: ['s'],
                docComment: '',
                isReady: false,
                split: false,
                type: 'redirect',
                body: [{ condition: { code: 's.ok' }, redirect: 'c-a-y' }, { redirect: 'c-a-z' }],
            },
        ]);
        expect(edges).toEqual([
            { from: 'c-a-x', to: 'c-a-y', kind: 'redirect', conditional: true, resolved: false },
            { from: 'c-a-x', to: 'c-a-z', kind: 'redirect', conditional: false, resolved: false },
        ]);
    });
});
