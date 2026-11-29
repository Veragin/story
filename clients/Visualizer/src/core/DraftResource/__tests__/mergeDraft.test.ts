import { describe, expect, it } from 'vitest';
import { mergeDraft, WHOLE_DRAFT } from '../mergeDraft';

type TDraft = { title: string; body: string[]; note?: string };

const BASE: TDraft = { title: 'Base', body: ['a'], note: 'n' };

describe('mergeDraft', () => {
    it('keeps my edits and takes theirs for the fields I did not touch', () => {
        const mine = { ...BASE, title: 'Mine' };
        const theirs = { ...BASE, body: ['a', 'b'] };
        expect(mergeDraft(BASE, mine, theirs)).toEqual({
            draft: { title: 'Mine', body: ['a', 'b'], note: 'n' },
            conflicts: [],
        });
    });

    it('names the fields changed on both sides and keeps mine there', () => {
        const mine = { ...BASE, title: 'Mine', body: ['x'] };
        const theirs = { ...BASE, title: 'Theirs', note: 'theirs' };
        expect(mergeDraft(BASE, mine, theirs)).toEqual({
            draft: { title: 'Mine', body: ['x'], note: 'theirs' },
            conflicts: ['title'],
        });
    });

    it('does not count the same change on both sides as a conflict', () => {
        const mine = { ...BASE, title: 'Same' };
        const theirs = { ...BASE, title: 'Same' };
        expect(mergeDraft(BASE, mine, theirs).conflicts).toEqual([]);
    });

    it('compares nested values by content', () => {
        const mine = { ...BASE, body: ['a'] };
        const theirs = { ...BASE, body: ['b'] };
        expect(mergeDraft(BASE, mine, theirs)).toEqual({ draft: theirs, conflicts: [] });
    });

    it('removes a field I removed and adds one they added', () => {
        const mine: TDraft = { title: 'Base', body: ['a'] };
        const theirs: TDraft & { extra?: number } = { ...BASE, extra: 1 };
        const { draft, conflicts } = mergeDraft<TDraft>(BASE, mine, theirs);
        expect(draft).toEqual({ title: 'Base', body: ['a'], extra: 1 });
        expect('note' in draft).toBe(false);
        expect(conflicts).toEqual([]);
    });

    it('reports removing a field they changed as a conflict', () => {
        const mine: TDraft = { title: 'Base', body: ['a'] };
        const theirs = { ...BASE, note: 'theirs' };
        expect(mergeDraft(BASE, mine, theirs)).toEqual({
            draft: { title: 'Base', body: ['a'] },
            conflicts: ['note'],
        });
    });

    it('does not change its inputs', () => {
        const mine = { ...BASE, title: 'Mine' };
        const theirs = { ...BASE, body: ['b'] };
        mergeDraft(BASE, mine, theirs);
        expect(mine).toEqual({ ...BASE, title: 'Mine' });
        expect(theirs).toEqual({ ...BASE, body: ['b'] });
    });

    it('merges a draft that is not a record as one value', () => {
        expect(mergeDraft(['a'], ['a'], ['b'])).toEqual({ draft: ['b'], conflicts: [] });
        expect(mergeDraft(['a'], ['m'], ['a'])).toEqual({ draft: ['m'], conflicts: [] });
        expect(mergeDraft(['a'], ['m'], ['t'])).toEqual({ draft: ['m'], conflicts: [WHOLE_DRAFT] });
        expect(mergeDraft<string | null>(null, 'm', 't')).toEqual({ draft: 'm', conflicts: [WHOLE_DRAFT] });
    });
});
