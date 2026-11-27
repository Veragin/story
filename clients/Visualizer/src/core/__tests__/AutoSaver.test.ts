import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoSaver, type TAutoSaverOptions, type TStaleResolution } from '../AutoSaver';

class StaleError extends Error {}

type TDeferred = { resolve: () => void; reject: (e: unknown) => void };

const setup = (overrides: Partial<TAutoSaverOptions> = {}) => {
    const save = vi.fn<TAutoSaverOptions['save']>(() => Promise.resolve());
    const onStale = vi.fn<TAutoSaverOptions['onStale']>((e) => (e instanceof StaleError ? 'retry' : null));
    const saver = new AutoSaver({ delayMs: 100, maxStaleRetries: 3, save, onStale, ...overrides });
    return { saver, save, onStale };
};

const deferredSave = () => {
    const pending: TDeferred[] = [];
    const save = vi.fn(
        () =>
            new Promise<void>((resolve, reject) => {
                pending.push({ resolve, reject });
            })
    );
    return { save, pending };
};

const tick = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('AutoSaver — debounce', () => {
    it('starts idle and clean', () => {
        const { saver } = setup();
        expect(saver.status).toBe('idle');
        expect(saver.error).toBeNull();
        expect(saver.hasUnsavedChanges).toBe(false);
    });

    it('saves once after the delay, restarting it on every edit', async () => {
        const { saver, save } = setup();
        saver.markDirty();
        expect(saver.status).toBe('pending');
        await vi.advanceTimersByTimeAsync(60);
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(60);
        expect(save).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(40);
        expect(save).toHaveBeenCalledTimes(1);
        expect(saver.status).toBe('saved');
        expect(saver.hasUnsavedChanges).toBe(false);
    });

    it('reports saving while the write is in flight', async () => {
        const { save, pending } = deferredSave();
        const { saver } = setup({ save });
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(saver.status).toBe('saving');
        expect(saver.isSaving).toBe(true);
        expect(saver.isDirty).toBe(false);
        expect(saver.hasUnsavedChanges).toBe(true);
        pending[0].resolve();
        await tick();
        expect(saver.status).toBe('saved');
        expect(saver.isSaving).toBe(false);
    });

    it('does nothing when nothing is dirty', async () => {
        const { saver, save } = setup();
        await saver.flush();
        await saver.save();
        expect(save).not.toHaveBeenCalled();
        expect(saver.status).toBe('idle');
    });

    it('skips the save when marked clean before the timer fires', async () => {
        const { saver, save } = setup();
        saver.markDirty();
        saver.markClean();
        await vi.advanceTimersByTimeAsync(100);
        expect(save).not.toHaveBeenCalled();
    });
});

describe('AutoSaver — coalescing', () => {
    it('coalesces edits made during a save into one follow-up save', async () => {
        const { save, pending } = deferredSave();
        const { saver } = setup({ save });
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(save).toHaveBeenCalledTimes(1);
        saver.markDirty();
        saver.markDirty();
        saver.markDirty();
        pending[0].resolve();
        await tick();
        expect(saver.status).toBe('pending');
        await vi.advanceTimersByTimeAsync(100);
        expect(save).toHaveBeenCalledTimes(2);
        pending[1].resolve();
        await tick();
        expect(saver.status).toBe('saved');
    });

    it('a save call during a save waits for it and saves again only when still dirty', async () => {
        const { save, pending } = deferredSave();
        const { saver } = setup({ save });
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        const second = saver.save();
        pending[0].resolve();
        await second;
        expect(save).toHaveBeenCalledTimes(1);
    });
});

describe('AutoSaver — stale retry', () => {
    it('merges and retries a stale save', async () => {
        const { saver, save, onStale } = setup();
        const stale = new StaleError('stale');
        save.mockRejectedValueOnce(stale);
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(onStale).toHaveBeenCalledWith(stale);
        expect(save).toHaveBeenCalledTimes(2);
        expect(saver.status).toBe('saved');
        expect(saver.isDirty).toBe(false);
    });

    it('awaits an async merge before retrying', async () => {
        const order: string[] = [];
        const { saver, save } = setup({
            onStale: async (): Promise<TStaleResolution> => {
                await Promise.resolve();
                order.push('merge');
                return 'retry';
            },
        });
        save.mockImplementationOnce(() => {
            order.push('save');
            return Promise.reject(new StaleError());
        });
        save.mockImplementationOnce(() => {
            order.push('save');
            return Promise.resolve();
        });
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(order).toEqual(['save', 'merge', 'save']);
    });

    it('stops when the merge leaves nothing to save', async () => {
        const { saver, save } = setup({ onStale: (): TStaleResolution => 'settled' });
        save.mockRejectedValueOnce(new StaleError());
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(save).toHaveBeenCalledTimes(1);
        expect(saver.status).toBe('saved');
        expect(saver.hasUnsavedChanges).toBe(false);
    });

    it('gives up after maxStaleRetries retries and keeps the edits dirty', async () => {
        const onError = vi.fn();
        const { saver, save, onStale } = setup({ onError });
        save.mockRejectedValue(new StaleError('still stale'));
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(save).toHaveBeenCalledTimes(4);
        expect(onStale).toHaveBeenCalledTimes(3);
        expect(saver.status).toBe('error');
        expect(saver.error).toBe('still stale');
        expect(saver.isDirty).toBe(true);
        expect(onError).toHaveBeenCalledTimes(1);
    });

    it('honours a single retry', async () => {
        const { saver, save } = setup({ maxStaleRetries: 1 });
        save.mockRejectedValue(new StaleError());
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(save).toHaveBeenCalledTimes(2);
        expect(saver.status).toBe('error');
    });

    it('does not retry other errors', async () => {
        const { saver, save, onStale } = setup();
        save.mockRejectedValueOnce(new Error('offline'));
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(onStale).toHaveBeenCalledTimes(1);
        expect(save).toHaveBeenCalledTimes(1);
        expect(saver.status).toBe('error');
        expect(saver.error).toBe('offline');
    });

    it('reports a failing merge as the error', async () => {
        const { saver, save } = setup({
            onStale: () => {
                throw new Error('refetch failed');
            },
        });
        save.mockRejectedValueOnce(new StaleError());
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(saver.status).toBe('error');
        expect(saver.error).toBe('refetch failed');
    });

    it('does not reschedule after an error', async () => {
        const { saver, save } = setup();
        save.mockRejectedValueOnce(new Error('offline'));
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(1000);
        expect(save).toHaveBeenCalledTimes(1);
    });
});

describe('AutoSaver — flush, retry, cancel', () => {
    it('flush saves immediately and skips the timer', async () => {
        const { saver, save } = setup();
        saver.markDirty();
        await saver.flush();
        expect(save).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(100);
        expect(save).toHaveBeenCalledTimes(1);
    });

    it('flush waits for a save in flight and then saves newer edits', async () => {
        const { save, pending } = deferredSave();
        const { saver } = setup({ save });
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        saver.markDirty();
        const flushed = saver.flush();
        pending[0].resolve();
        await tick();
        expect(save).toHaveBeenCalledTimes(2);
        pending[1].resolve();
        await flushed;
        expect(saver.status).toBe('saved');
    });

    it('retry saves again after an error', async () => {
        const { saver, save } = setup();
        save.mockRejectedValueOnce(new Error('offline'));
        saver.markDirty();
        await vi.advanceTimersByTimeAsync(100);
        expect(saver.status).toBe('error');
        await saver.retry();
        expect(save).toHaveBeenCalledTimes(2);
        expect(saver.status).toBe('saved');
        expect(saver.error).toBeNull();
    });

    it('cancel drops the pending edits', async () => {
        const { saver, save } = setup();
        saver.markDirty();
        saver.cancel();
        await vi.advanceTimersByTimeAsync(100);
        expect(save).not.toHaveBeenCalled();
        expect(saver.hasUnsavedChanges).toBe(false);
    });

    it('runs afterSave once the save settled', async () => {
        const afterSave = vi.fn(() => {
            expect(saver.isSaving).toBe(false);
            return Promise.resolve();
        });
        const { saver } = setup({ afterSave });
        saver.markDirty();
        await saver.flush();
        expect(afterSave).toHaveBeenCalledTimes(1);
    });
});
