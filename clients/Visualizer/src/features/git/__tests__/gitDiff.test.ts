import { describe, expect, it } from 'vitest';
import { parseDiff } from '../gitDiff';

describe('parseDiff', () => {
    it('is empty for no diff', () => {
        expect(parseDiff('')).toEqual([]);
    });

    it('tells headers, hunks, edits and context apart; a removed "--- " line stays an edit', () => {
        const diff = [
            'diff --git a/data/a.ts b/data/a.ts',
            'index 1..2 100644',
            '--- a/data/a.ts',
            '+++ b/data/a.ts',
            '@@ -1,3 +1,3 @@',
            ' keep',
            '--- old',
            '+new',
            '\\ No newline at end of file',
            '',
        ].join('\n');
        expect(parseDiff(diff).map((l) => l.kind)).toEqual([
            'meta',
            'meta',
            'meta',
            'meta',
            'hunk',
            'context',
            'removed',
            'added',
            'meta',
        ]);
    });

    it('leaves a hunk at the next file header', () => {
        const diff = '@@ -1 +1 @@\n-a\ndiff --git a/b b/b\n--- a/b\n';
        expect(parseDiff(diff).map((l) => l.kind)).toEqual(['hunk', 'removed', 'meta', 'meta']);
    });
});
