import '@story/shared';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, type TMockBackend } from '../../../app/mockBackend';
import {
    $,
    $$,
    click,
    get,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { createMockAuth, settle } from '../../../test-utils/mockModules';
import { GitCommitDialog } from '../GitCommitDialog';
import { GitModule } from '../../../modules/GitModule/GitModule';
import { StoryEvents } from '../../../core/events/StoryEvents';
import { modals } from '../../../shell/modals';
import { ModalHost } from '../../../shell/ModalHost';

describe('GitCommitDialog', () => {
    let api: TMockBackend;
    let store: GitModule;
    let release: () => void;
    let onClose: ReturnType<typeof vi.fn<() => void>>;
    let onCommitted: ReturnType<typeof vi.fn<() => void>>;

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
        const layout = await api.apis.chapter.getTimelineLayout({});
        await api.apis.chapter.updateTimelineLayout({}, layout);
        await settle();
        onClose = vi.fn<() => void>();
        onCommitted = vi.fn<() => void>();
        await mountAsync(
            <>
                <GitCommitDialog
                    store={store}
                    onClose={onClose}
                    onCommitted={onCommitted}
                />
                <ModalHost />
            </>
        );
    });

    afterEach(() => {
        act(() => modals.closeAll());
        unmount();
        release();
    });

    const submit = () =>
        act(async () => {
            click('[role=dialog] button[type=submit]');
            await settle();
        });

    it('lists the changes by kind, needs a message, and commits and pushes', async () => {
        expect(get('[data-kind=modified]').textContent).toContain(
            'data/layout/timeline.ts'
        );
        expect(
            get<HTMLButtonElement>('[role=dialog] button[type=submit]').disabled
        ).toBe(true);
        expect(
            get<HTMLInputElement>('input[aria-label="Push after commit"]')
                .checked
        ).toBe(true);

        typeInto(
            get<HTMLTextAreaElement>('textarea[aria-label=Message]'),
            'Tidy the timeline'
        );
        await submit();

        expect(onCommitted).toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(store.dirty).toBe(false);
        expect(store.status?.ahead).toBe(0);
    });

    it('commits only the checked files, every file checked by default', async () => {
        await act(async () => {
            const chapterLayout = await api.apis.chapter.getChapterLayout({
                chapterId: 'village',
            });
            await api.apis.chapter.updateChapterLayout(
                { chapterId: 'village' },
                chapterLayout
            );
            await settle();
        });
        const boxes = $$<HTMLInputElement>('[data-path] input[type=checkbox]');
        expect(boxes.map((b) => b.checked)).toEqual([true, true]);
        const chapterPath = store.status?.changes.find(
            (c) => c.path !== 'data/layout/timeline.ts'
        )?.path;
        expect(chapterPath).toBeDefined();

        act(() => click('input[aria-label="data/layout/timeline.ts"]'));
        expect(
            get<HTMLInputElement>('input[aria-label="data/layout/timeline.ts"]')
                .checked
        ).toBe(false);
        typeInto(
            get<HTMLTextAreaElement>('textarea[aria-label=Message]'),
            'Only the chapter'
        );
        await submit();

        expect(onCommitted).toHaveBeenCalled();
        expect(store.status?.changes).toEqual([
            { path: 'data/layout/timeline.ts', kind: 'modified' },
        ]);
    });

    it('shows the changes of a file without toggling its checkbox', async () => {
        await act(async () => {
            click(
                '[data-path="data/layout/timeline.ts"] [data-action=show-changes]'
            );
            await settle();
        });

        expect(
            get<HTMLInputElement>('input[aria-label="data/layout/timeline.ts"]')
                .checked
        ).toBe(true);
        expect(get('[data-git-diff]').textContent).toContain(
            '+++ b/data/layout/timeline.ts'
        );
        expect($$('[data-line=added]').length).toBeGreaterThan(0);
        expect(get<HTMLButtonElement>('[data-action=show-edit]').disabled).toBe(
            false
        );
    });

    it('cannot commit with every file unchecked', () => {
        typeInto(
            get<HTMLTextAreaElement>('textarea[aria-label=Message]'),
            'Nothing'
        );
        act(() => click('input[aria-label="data/layout/timeline.ts"]'));
        expect(
            get<HTMLButtonElement>('[role=dialog] button[type=submit]').disabled
        ).toBe(true);
    });

    it('shows a rejected push and recovers with pull then push', async () => {
        api.simulateRemoteGitCommit({ subject: 'From elsewhere' });
        typeInto(
            get<HTMLTextAreaElement>('textarea[aria-label=Message]'),
            'Local work'
        );
        await submit();

        expect(onCommitted).not.toHaveBeenCalled();
        expect(get('[role=dialog]').textContent).toContain(
            'Committed locally, but the push failed'
        );
        expect($('textarea[aria-label=Message]')).toBeNull();
        const pullThenPush = $$('[role=dialog] button').find(
            (b) => b.textContent === 'Pull then push'
        );
        expect(pullThenPush).toBeDefined();

        await act(async () => {
            pullThenPush?.click();
            await settle();
        });
        expect(onCommitted).toHaveBeenCalled();
        expect(store.status).toMatchObject({ ahead: 0, behind: 0 });
    });
});
