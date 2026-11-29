import '@story/shared'; // installs the global `_`
import { afterEach, describe, expect, it, vi } from 'vitest';
import CodeIcon from '@mui/icons-material/Code';
import NotesIcon from '@mui/icons-material/Notes';
import { $, click, get, mount, unmount } from '../../../test-utils/dom';
import { ViewToggle } from '../ViewToggle';

describe('ViewToggle', () => {
    afterEach(unmount);

    const render = (onChange: (value: 'code' | 'notes') => void) =>
        mount(
            <ViewToggle
                options={[
                    { value: 'code', icon: CodeIcon, label: 'Code' },
                    {
                        value: 'notes',
                        icon: NotesIcon,
                        label: 'Notes',
                        empty: true,
                    },
                ]}
                value="code"
                onChange={onChange}
                ariaLabel="Field view"
            />
        );

    it('reports a newly chosen option and ignores the current one', () => {
        const onChange = vi.fn();
        render(onChange);
        expect(get('[role=group]').getAttribute('aria-label')).toBe(
            'Field view'
        );
        click('[data-action="show-code"]');
        expect(onChange).not.toHaveBeenCalled();
        click('[data-action="show-notes"]');
        expect(onChange).toHaveBeenCalledWith('notes');
    });

    it('marks an empty option that is not shown', () => {
        render(() => {});
        expect(
            get('[data-action="show-notes"]').getAttribute('data-empty')
        ).toBe('true');
        expect($('[data-action="show-code"] .MuiBadge-dot')).toBeNull();
        expect($('[data-action="show-notes"] .MuiBadge-invisible')).toBeNull();
    });
});
