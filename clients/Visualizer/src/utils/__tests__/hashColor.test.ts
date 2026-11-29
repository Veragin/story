import { describe, expect, it } from 'vitest';
import { hashColor } from '../hashColor';

const PALETTE = ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4db6ac', '#f06292', '#aed581'];

// pinned from the three hash functions hashColor replaced, so the colours stay the same
const CASES: [key: string, palette: string, int32Hsl: string, mod360Hsl: string][] = [
    ['', '#e57373', 'hsl(0, 40%, 34%)', 'hsl(0, 65%, 62%)'],
    ['a', '#64b5f6', 'hsl(97, 40%, 34%)', 'hsl(97, 65%, 62%)'],
    ['hero', '#81c784', 'hsl(10, 40%, 34%)', 'hsl(10, 65%, 62%)'],
    ['villain', '#ffb74d', 'hsl(171, 40%, 34%)', 'hsl(91, 65%, 62%)'],
    ['castle', '#e57373', 'hsl(280, 40%, 34%)', 'hsl(336, 65%, 62%)'],
    ['darkForest', '#ffb74d', 'hsl(115, 40%, 34%)', 'hsl(235, 65%, 62%)'],
    ['player.location', '#81c784', 'hsl(346, 40%, 34%)', 'hsl(26, 65%, 62%)'],
    ['my_long_location_id_42', '#e57373', 'hsl(112, 40%, 34%)', 'hsl(16, 65%, 62%)'],
];

describe('hashColor', () => {
    it.each(CASES)('keeps the colours of %j', (key, palette, int32Hsl, mod360Hsl) => {
        expect(hashColor(key, PALETTE)).toBe(palette);
        expect(hashColor(key, { saturation: 40, lightness: 34 })).toBe(int32Hsl);
        expect(hashColor(key, { saturation: 65, lightness: 62, hue: 'mod360' })).toBe(mod360Hsl);
    });
});
