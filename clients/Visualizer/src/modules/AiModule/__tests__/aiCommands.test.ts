import '@story/shared';
import { describe, expect, it } from 'vitest';
import { commandHelp, commandSuggestions } from '../aiCommands';

describe('aiCommands', () => {
    it('suggests the implement-from-description skill command with its argument', () => {
        expect(commandSuggestions('impl')).toEqual([
            {
                key: '/implement-from-description',
                label: '/implement-from-description <passage-id>',
                detail: 'Implement a passage from its description',
                value: '/implement-from-description',
                continues: false,
            },
        ]);
    });

    it('lists the skill command in the help', () => {
        expect(commandHelp()).toContain(
            '/implement-from-description <passage-id> · Implement a passage from its description'
        );
    });
});
