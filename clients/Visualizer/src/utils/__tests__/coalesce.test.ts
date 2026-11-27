import { describe, expect, it } from 'vitest';
import { coalesce } from '../coalesce';

const deferred = () => {
    let resolve = () => {};
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
};

describe('coalesce', () => {
    it('runs once when not called again while running', async () => {
        let runs = 0;
        const run = coalesce(() => {
            runs++;
            return Promise.resolve();
        });
        await run();
        expect(runs).toBe(1);
    });

    it('folds any number of calls during a run into exactly one more run', async () => {
        const gates = [deferred(), deferred()];
        let runs = 0;
        const run = coalesce(async () => {
            await gates[runs++].promise;
        });

        const first = run();
        const second = run();
        const third = run();
        expect(second).toBe(first);
        expect(third).toBe(first);

        gates[0].resolve();
        await Promise.resolve();
        gates[1].resolve();
        await first;
        expect(runs).toBe(2);
    });

    it('starts afresh after a run finished', async () => {
        let runs = 0;
        const run = coalesce(() => {
            runs++;
            return Promise.resolve();
        });
        await run();
        await run();
        expect(runs).toBe(2);
    });

    it('rejects the callers and recovers when a run throws', async () => {
        let fail = true;
        const run = coalesce(() => (fail ? Promise.reject(new Error('boom')) : Promise.resolve()));
        await expect(run()).rejects.toThrow('boom');
        fail = false;
        await expect(run()).resolves.toBeUndefined();
    });
});
