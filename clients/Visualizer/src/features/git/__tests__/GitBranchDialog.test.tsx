import '@story/shared';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TimeManager } from '@story/shared';
import { createMockBackend, type TMockBackend } from '../../../app/mockBackend';
import {
    $$,
    get,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { visualizerStoreContext } from '../../../app/timeManager';
import { ModalHost } from '../../../shell/ModalHost';
import { modals } from '../../../shell/modals';
import { createMockAuth, settle } from '../../../test-utils/mockModules';
import { GitBranchDialog } from '../GitBranchDialog';
import { GitModule } from '../../../modules/GitModule/GitModule';
import { StoryEvents } from '../../../core/events/StoryEvents';

describe('GitBranchDialog', () => {
    let api: TMockBackend;
    let store: GitModule;
    let release: () => void;

    const edit = async () => {
        const layout = await api.apis.chapter.getTimelineLayout({});
        await api.apis.chapter.updateTimelineLayout({}, layout);
        await act(settle);
    };

    const buttonByText = (text: string) => {
        const button = $$<HTMLButtonElement>('button').find(
            (b) => b.textContent === text
        );
        if (!button) throw new Error(`No ${text} button`);
        return button;
    };

    const press = (button: HTMLElement) =>
        act(async () => {
            button.click();
            await settle();
        });

    const switchButton = (name: string) => {
        const button =
            branchRow(name).querySelector<HTMLElement>('[role=button]');
        if (!button) throw new Error(`No ${name} button`);
        return button;
    };

    const branchRow = (name: string) => {
        const row = $$('[role=dialog] li').find((li) =>
            li.textContent?.startsWith(name)
        );
        if (!row) throw new Error(`No ${name} row`);
        return row;
    };

    beforeEach(async () => {
        const events = new StoryEvents({ createEventSource: undefined });
        api = createMockBackend({ events });
        store = new GitModule({
            api: api.apis.git,
            auth: createMockAuth(api),
            events,
            refreshDelayMs: 0,
        });
        release = store.start();
        await settle();
        await store.setup({
            remoteUrl: 'https://example.com/story.git',
            branch: 'main',
            initial: 'push',
        });
        await store.checkout('feature', true);
        await store.checkout('main', false);
        api.simulateRemoteGitCommit({
            branch: 'theirs',
            subject: 'Their work',
        });
        await mountAsync(
            <visualizerStoreContext.Provider
                value={{ timeManager: new TimeManager() }}
            >
                <GitBranchDialog store={store} onClose={() => {}} />
                <ModalHost />
            </visualizerStoreContext.Provider>
        );
        await act(settle);
    });

    afterEach(() => {
        act(() => modals.closeAll());
        unmount();
        release();
    });

    it('lists the branches, and fetch brings in the remote ones', async () => {
        expect(branchRow('main').textContent).toContain('Initial story');
        expect($$('[role=dialog] li').map((li) => li.textContent)).not.toEqual(
            expect.arrayContaining([expect.stringContaining('theirs')])
        );
        await press(buttonByText('Fetch'));
        expect(branchRow('theirs').textContent).toContain('Their work');
    });

    it('with uncommitted changes, asks first; discard then switches', async () => {
        await edit();
        await press(switchButton('feature'));
        expect(document.body.textContent).toContain('Uncommitted changes');

        await press(buttonByText('Discard changes'));
        expect(store.status).toMatchObject({ branch: 'feature', changes: [] });
    });

    it('with uncommitted changes, commit & push runs before the switch', async () => {
        await edit();
        await press(switchButton('feature'));
        await press(buttonByText('Commit & push'));

        typeInto(
            get<HTMLTextAreaElement>('textarea[aria-label=Message]'),
            'Before switching'
        );
        const [, commit] = $$('button[type=submit]');
        await press(commit);
        expect(store.status).toMatchObject({ branch: 'feature', changes: [] });
        await store.checkout('main', false);
        expect(store.status?.head?.subject).toBe('Before switching');
    });

    it('deletes a branch after confirming', async () => {
        await press(get('[aria-label="Delete feature"]'));
        await press(buttonByText('Delete'));
        expect(store.status?.localBranches).toEqual(['main']);
        expect(
            $$('[role=dialog] li').some((li) =>
                li.textContent?.startsWith('feature')
            )
        ).toBe(false);
    });
});
