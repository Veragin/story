import { describe, expect, it } from 'vitest';
import type { TDiagnosticDto, TLinkDto } from '@story/protocol';
import { formatDelta } from '../CostField/costCode';
import { choiceHasDiagnostics, choiceSummary, type TSummaryPart } from '../PassageEditor/choiceSummary';

const plain = (parts: TSummaryPart[]) => parts.map((p) => ('code' in p ? 'ƒ' : p.text)).join('');

const items = [
    { id: 'bread', label: 'Bread' },
    { id: 'knife', label: 'Knife' },
];

const summary = (choice: Partial<TLinkDto>) => {
    const s = choiceSummary({ text: 'Go', passageId: 'village-thomas-forest', ...choice }, items);
    return { text: plain(s.text), details: plain(s.details) };
};

describe('formatDelta', () => {
    it('formats minutes, hours, days and seconds', () => {
        expect(formatDelta(60)).toBe('1 min');
        expect(formatDelta(2 * 3600 + 5 * 60)).toBe('2 h 5 min');
        expect(formatDelta(86400 + 3 * 3600)).toBe('1 d 3 h');
        expect(formatDelta(90)).toBe('1 min 30 s');
        expect(formatDelta(0)).toBe('0 min');
    });
});

describe('choiceSummary', () => {
    it('shows the text and leaves out a literal target', () => {
        expect(summary({})).toEqual({ text: 'Go', details: '' });
    });

    it('shows a plain duration, and leaves a zero one out', () => {
        expect(summary({ cost: { seconds: 60 } }).details).toBe('(1 min)');
        expect(summary({ cost: { seconds: 0 } }).details).toBe('');
    });

    it('shows time, items and tools in the SinglePlayer format, with item names', () => {
        const cost = {
            time: { seconds: 600 },
            items: [
                { id: 'bread', amount: 2 },
                { id: 'apple', amount: 1 },
            ],
            tools: ['knife'],
        };
        expect(summary({ cost }).details).toBe('(10 min) (2 Bread, 1 apple) [Knife]');
    });

    it('shows code-valued parts as ƒ with their code', () => {
        const s = choiceSummary(
            {
                text: { code: "_('Go')" },
                passageId: { code: 'next' },
                cost: { time: { code: 'DeltaTime.fromMin(n)' }, tools: { code: 'tools' } },
            },
            items
        );
        expect(plain(s.text)).toBe('ƒ');
        expect(plain(s.details)).toBe('ƒ (ƒ) [ƒ]');
        expect(s.details[0]).toEqual({ code: 'next' });
        expect(summary({ cost: { code: 'cost' } }).details).toBe('(ƒ)');
    });

    it('has no text part for an empty text', () => {
        expect(summary({ text: '' }).text).toBe('');
    });

    it('shows a code target as ƒ, even without a cost', () => {
        const s = choiceSummary({ text: 'Go', passageId: { code: 'next' } }, items);
        expect(s.details).toEqual([{ code: 'next' }]);
        expect(summary({ passageId: { code: 'next' }, cost: { seconds: 60 } }).details).toBe('ƒ (1 min)');
    });
});

describe('choiceHasDiagnostics', () => {
    const d: TDiagnosticDto = { file: 'f.ts', line: 1, column: 1, message: 'bad' };
    it('looks at the choice and every field under it', () => {
        const byField = new Map([['body.0.links.1.cost.items', [d]]]);
        const diag = (path: string) => byField.get(path) ?? [];
        expect(choiceHasDiagnostics(diag, 'body.0.links.1')).toBe(true);
        expect(choiceHasDiagnostics(diag, 'body.0.links.0')).toBe(false);
    });
});
