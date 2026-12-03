import { describe, expect, it } from 'vitest';
import { CONNECTION_GAP, connectionRoute } from '../canvas/connectionRoute';

const G = CONNECTION_GAP;

describe('connectionRoute', () => {
    it('is a straight line from the parent end to the child start on the same row', () => {
        expect(connectionRoute({ x: 0, y: 0, width: 100, height: 50 }, { x: 200, y: 0, width: 80, height: 50 })).toEqual([
            { x: 100, y: 25 },
            { x: 200, y: 25 },
        ]);
    });

    it('turns down right after the parent when the child starts later on another row', () => {
        expect(
            connectionRoute({ x: 0, y: 0, width: 100, height: 50 }, { x: 200, y: 100, width: 80, height: 50 })
        ).toEqual([
            { x: 100, y: 25 },
            { x: 100 + G, y: 25 },
            { x: 100 + G, y: 125 },
            { x: 200, y: 125 },
        ]);
    });

    it('goes around through the gap between the rows when the child starts before the parent ends', () => {
        expect(
            connectionRoute({ x: 0, y: 0, width: 100, height: 50 }, { x: 40, y: 100, width: 80, height: 50 })
        ).toEqual([
            { x: 100, y: 25 },
            { x: 100 + G, y: 25 },
            { x: 100 + G, y: 75 },
            { x: 40 - G, y: 75 },
            { x: 40 - G, y: 125 },
            { x: 40, y: 125 },
        ]);
    });

    it('passes below both chapters when they overlap vertically', () => {
        const route = connectionRoute({ x: 0, y: 0, width: 100, height: 50 }, { x: 40, y: 20, width: 80, height: 50 });
        expect(route[2]).toEqual({ x: 100 + G, y: 70 + G });
        expect(route[route.length - 1]).toEqual({ x: 40, y: 45 });
    });
});
