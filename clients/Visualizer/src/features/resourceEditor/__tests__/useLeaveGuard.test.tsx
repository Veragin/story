import '@story/shared'; // installs the global `_`
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { click, get, mount, unmount } from '../../../test-utils/dom';
import { leaveGuard, ModalHost, type TRoute } from '../../../shell';
import type { IEditorSource } from '../editorSource';
import { useLeaveGuard } from '../useLeaveGuard';

// the dialog's focus ripple and transitions run on timers
const settle = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 0)));

const MAP: TRoute = { page: 'map' };
const TIMELINE: TRoute = { page: 'timeline' };

const source = (dirty: boolean): IEditorSource => ({
    dirty,
    saving: false,
    stale: null,
    discard: vi.fn(),
    save: vi.fn(() => Promise.resolve(true)),
});

const Editor = ({ source: s }: { source: IEditorSource }) => {
    useLeaveGuard(s, {
        label: 'Draft',
        keeps: (route) => route.page === 'timeline',
    });
    return null;
};

describe('useLeaveGuard', () => {
    afterEach(unmount);

    it('guards leaving a dirty editor while it is mounted', () => {
        mount(<Editor source={source(true)} />);
        expect(leaveGuard.blocks(MAP)).toBe(true);
        expect(leaveGuard.blocks(TIMELINE)).toBe(false);
        unmount();
        expect(leaveGuard.blocks(MAP)).toBe(false);
    });

    it('lets a clean editor go', () => {
        mount(<Editor source={source(false)} />);
        expect(leaveGuard.blocks(MAP)).toBe(false);
    });

    it.each([
        ['save', true],
        ['discard', true],
        ['stay', false],
    ] as const)('asks in a dialog and answers %s', async (action, leaves) => {
        const dirty = source(true);
        mount(
            <>
                <Editor source={dirty} />
                <ModalHost />
            </>
        );
        let confirmed: Promise<boolean> = Promise.resolve(false);
        act(() => {
            confirmed = leaveGuard.confirm(MAP);
        });
        await settle();
        expect(get('.MuiDialogTitle-root').textContent).toBe(
            'Draft has unsaved changes'
        );
        click(`[data-action="${action}"]`);
        await settle();
        await expect(confirmed).resolves.toBe(leaves);
        expect(dirty.save).toHaveBeenCalledTimes(action === 'save' ? 1 : 0);
        expect(dirty.discard).toHaveBeenCalledTimes(
            action === 'discard' ? 1 : 0
        );
    });
});
