import '@story/shared'; // installs the global `_`
import { afterEach, describe, expect, it, vi } from 'vitest';
import { $, click, get, mount, unmount } from '../../../test-utils/dom';
import { ErrorAlert } from '../ErrorAlert';

describe('ErrorAlert', () => {
    afterEach(unmount);

    it('renders nothing without an error', () => {
        mount(<ErrorAlert error={null} onRetry={() => {}} />);
        expect($('.MuiAlert-root')).toBeNull();
    });

    it('shows the message without actions by default', () => {
        mount(<ErrorAlert error="Could not save" />);
        expect(get('.MuiAlert-message').textContent).toBe('Could not save');
        expect($('.MuiAlert-action')).toBeNull();
    });

    it('shows the message and retries on click', () => {
        const onRetry = vi.fn();
        mount(<ErrorAlert error="Could not load" onRetry={onRetry} />);
        expect(get('.MuiAlert-message').textContent).toBe('Could not load');
        click('.MuiAlert-action button');
        expect(onRetry).toHaveBeenCalledOnce();
    });
});
