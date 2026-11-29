import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UI_STATE_PREFIX } from '../../uiState';
import { clearDraft, DraftWriter, readDraft, writeDraft } from '../draftStorage';

const stored = (draft: string) => ({ baseVersion: 'v1', base: 'base', draft });

const rawOf = (persistKey: string) => sessionStorage.getItem(`${UI_STATE_PREFIX}draft:${persistKey}`);

describe('draftStorage', () => {
    beforeEach(() => sessionStorage.clear());
    afterEach(() => vi.useRealTimers());

    it('stores the base version, the base and the draft under draft:<persistKey>', () => {
        writeDraft('passage:a', stored('mine'));
        expect(JSON.parse(rawOf('passage:a') ?? 'null')).toEqual(stored('mine'));
        expect(readDraft('passage:a')).toEqual(stored('mine'));
        clearDraft('passage:a');
        expect(rawOf('passage:a')).toBeNull();
        expect(readDraft('passage:a')).toBeNull();
    });

    it('ignores what is not a stored draft', () => {
        sessionStorage.setItem(`${UI_STATE_PREFIX}draft:x`, JSON.stringify({ version: 'v1', draft: {} }));
        expect(readDraft('x')).toBeNull();
        sessionStorage.setItem(`${UI_STATE_PREFIX}draft:x`, '{broken');
        expect(readDraft('x')).toBeNull();
    });

    describe('DraftWriter', () => {
        it('writes the first change at once and later ones at most every delay', () => {
            vi.useFakeTimers();
            const writer = new DraftWriter(100);
            writer.write('k', stored('1'));
            expect(readDraft('k')?.draft).toBe('1');
            writer.write('k', stored('2'));
            writer.write('k', stored('3'));
            expect(readDraft('k')?.draft).toBe('1');
            vi.advanceTimersByTime(100);
            expect(readDraft('k')?.draft).toBe('3');
            vi.advanceTimersByTime(100);
            writer.write('k', stored('4'));
            expect(readDraft('k')?.draft).toBe('4');
        });

        it('drops a pending write when its key is cleared', () => {
            vi.useFakeTimers();
            const writer = new DraftWriter(100);
            writer.write('k', stored('1'));
            writer.write('k', stored('2'));
            writer.clear('k');
            vi.advanceTimersByTime(100);
            expect(readDraft('k')).toBeNull();
        });

        it('writes a pending draft before it starts on another key', () => {
            vi.useFakeTimers();
            const writer = new DraftWriter(100);
            writer.write('a', stored('1'));
            writer.write('a', stored('2'));
            writer.write('b', stored('3'));
            expect(readDraft('a')?.draft).toBe('2');
            vi.advanceTimersByTime(100);
            expect(readDraft('b')?.draft).toBe('3');
        });

        it('writes a pending draft on flush', () => {
            vi.useFakeTimers();
            const writer = new DraftWriter(100);
            writer.write('k', stored('1'));
            writer.write('k', stored('2'));
            writer.flush();
            expect(readDraft('k')?.draft).toBe('2');
        });
    });
});
