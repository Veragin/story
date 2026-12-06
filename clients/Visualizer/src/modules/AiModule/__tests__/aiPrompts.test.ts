import { describe, expect, it } from 'vitest';
import { implementFromDescriptionCommand } from '../aiPrompts';

describe('aiPrompts', () => {
    it('builds the implement-from-description command for a passage', () => {
        expect(implementFromDescriptionCommand('village-thomas-forest')).toBe(
            '/implement-from-description village-thomas-forest'
        );
    });
});
