import { describe, expect, it } from 'vitest';
import { deepEqual } from '../src/deepEqual';

describe('deepEqual', () => {
    it('compares primitives by identity', () => {
        expect(deepEqual(1, 1)).toBe(true);
        expect(deepEqual('a', 'a')).toBe(true);
        expect(deepEqual(1, '1')).toBe(false);
        expect(deepEqual(NaN, NaN)).toBe(false);
    });

    it('compares arrays item by item', () => {
        expect(deepEqual([1, [2, 3]], [1, [2, 3]])).toBe(true);
        expect(deepEqual([1, 2], [2, 1])).toBe(false);
        expect(deepEqual([1, 2], [1, 2, 3])).toBe(false);
        expect(deepEqual([], {})).toBe(false);
    });

    it('compares nested objects regardless of key order', () => {
        expect(deepEqual({ a: { b: [1, { c: 'x' }] }, d: 2 }, { d: 2, a: { b: [1, { c: 'x' }] } })).toBe(true);
        expect(deepEqual({ a: { b: [1, { c: 'x' }] } }, { a: { b: [1, { c: 'y' }] } })).toBe(false);
    });

    it('treats a key holding undefined like a missing key', () => {
        expect(deepEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
        expect(deepEqual({ a: 1 }, { a: 1, b: undefined })).toBe(true);
        expect(deepEqual({ a: undefined }, { a: null })).toBe(false);
    });

    it('handles null', () => {
        expect(deepEqual(null, null)).toBe(true);
        expect(deepEqual(null, {})).toBe(false);
        expect(deepEqual({}, null)).toBe(false);
        expect(deepEqual({ a: null }, { a: null })).toBe(true);
    });
});
