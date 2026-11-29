import { describe, expect, it, vi } from 'vitest';
import type { TChangeEvent } from '@story/protocol';
import { isStaleError } from '../../http/staleConflict';
import { createMockContext, type TMockEvents } from '../mockContext';

const mockEvents = (): TMockEvents => ({
    dispatch: vi.fn(),
    markSaved: vi.fn(),
    notifyWrite: vi.fn(),
    storyChanged: vi.fn(),
});

const change: TChangeEvent = { kind: 'chapter', id: 'village', version: 'v1', op: 'updated' };

describe('createMockContext', () => {
    it('counts versions', () => {
        const ctx = createMockContext();
        expect(ctx.nextVersion()).toBe('mock-1');
        expect(ctx.nextVersion()).toBe('mock-2');
        expect(ctx.lastVersion()).toBe('mock-2');
    });

    it("follows the route's effect on a write and copies the result", async () => {
        const events = mockEvents();
        const ctx = createMockContext({ events });
        const state = { version: 'mock-1' };
        const saved = await ctx.write('updateChapter', () => state);
        expect(saved).toEqual(state);
        expect(saved).not.toBe(state);
        expect(events.notifyWrite).toHaveBeenCalledTimes(1);
        expect(events.markSaved).toHaveBeenCalledWith('mock-1');

        await ctx.write('gitCommit', () => ({ version: 'mock-2' }));
        expect(events.notifyWrite).toHaveBeenCalledTimes(1);
        expect(events.markSaved).toHaveBeenCalledTimes(1);
    });

    it('tells observers about an own change at once and dispatches it on the next tick', () => {
        vi.useFakeTimers();
        const events = mockEvents();
        const ctx = createMockContext({ events });
        const observer = vi.fn();
        ctx.onEmit(observer);
        ctx.emit(change);
        expect(observer).toHaveBeenCalledWith(change);
        expect(events.dispatch).not.toHaveBeenCalled();
        vi.runAllTimers();
        expect(events.dispatch).toHaveBeenCalledWith(change);

        ctx.broadcast(change);
        vi.runAllTimers();
        expect(events.dispatch).toHaveBeenCalledTimes(2);
        expect(observer).toHaveBeenCalledTimes(1);
        vi.useRealTimers();
    });

    it('refuses a stale version with the current state', () => {
        const ctx = createMockContext();
        const current = { version: 'mock-3' };
        expect(() => ctx.checkVersion(current, 'mock-3')).not.toThrow();
        expect(() => ctx.checkVersion(undefined, '')).not.toThrow();
        try {
            ctx.checkVersion(current, 'mock-2');
            expect.unreachable();
        } catch (e) {
            expect(isStaleError(e)).toBe(true);
            expect(isStaleError(e) && e.current).toEqual(current);
        }
    });
});
