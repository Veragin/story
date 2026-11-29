import '@story/shared'; // installs the global `_`
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { click, get, mount, unmount } from '../../test-utils/dom';
import { LeaveDialog } from '../LeaveDialog';

describe('LeaveDialog', () => {
    afterEach(unmount);

    it('names the draft and answers Save, Discard or Stay', async () => {
        const onAnswer = vi.fn();
        mount(<LeaveDialog label="Annie" onAnswer={onAnswer} />);
        // the focus ripple of the autofocused Save starts after a tick
        await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
        expect(get('.MuiDialogTitle-root').textContent).toBe(
            'Annie has unsaved changes'
        );
        click('[data-action="save"]');
        click('[data-action="discard"]');
        click('[data-action="stay"]');
        expect(onAnswer.mock.calls).toEqual([['save'], ['discard'], ['stay']]);
    });
});
