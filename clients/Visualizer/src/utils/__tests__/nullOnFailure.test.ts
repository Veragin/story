import { describe, expect, it } from 'vitest';
import { nullOnFailure } from '../nullOnFailure';

describe('nullOnFailure', () => {
    it('passes a value through and turns a failure into null', async () => {
        expect(await nullOnFailure(Promise.resolve(3))).toBe(3);
        expect(await nullOnFailure(Promise.reject(new Error('gone')))).toBeNull();
    });
});
