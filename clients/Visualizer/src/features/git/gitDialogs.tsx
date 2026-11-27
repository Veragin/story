import type { TGitBranchDto } from '@story/protocol';
import { showToast } from '@story/ui';
import { modals, router } from '../../shell';
import { GitBranchDialog } from './GitBranchDialog';
import { GitCommitDialog } from './GitCommitDialog';
import {
    GitDeleteBranchDialog,
    type TDeleteBranchAnswer,
} from './GitDeleteBranchDialog';
import {
    GitDirtySwitchDialog,
    type TDirtySwitchChoice,
} from './GitDirtySwitchDialog';
import type { GitModule } from '../../modules/GitModule/GitModule';

const commitChanges = (store: GitModule): Promise<boolean> =>
    modals.ask<boolean>(
        (answer) => (
            <GitCommitDialog
                store={store}
                onClose={() => answer(false)}
                onCommitted={() => answer(true)}
            />
        ),
        false
    );

export const forcePush = async (store: GitModule): Promise<void> => {
    const confirmed = await modals.confirm({
        title: _('Force push?'),
        message: _(
            'This overwrites origin/%s with your local branch. Commits that only the remote has are lost.',
            store.status?.branch ?? ''
        ),
        danger: true,
        confirmLabel: _('Force push'),
    });
    if (!confirmed) return;
    const result = await store.forcePush();
    if (result.ok) showToast(_('Force pushed'), { variant: 'success' });
};

export const discardChanges = async (store: GitModule): Promise<void> => {
    const confirmed = await modals.confirm({
        title: _('Discard changes?'),
        message: _(
            'This drops all %d uncommitted changes. It cannot be undone.',
            store.changeCount
        ),
        danger: true,
        confirmLabel: _('Discard'),
    });
    if (!confirmed) return;
    const result = await store.discard();
    if (result.ok) showToast(_('Changes discarded'), { variant: 'success' });
};

export const askDeleteBranch = (
    branch: TGitBranchDto
): Promise<TDeleteBranchAnswer | null> =>
    modals.ask<TDeleteBranchAnswer | null>(
        (answer) => (
            <GitDeleteBranchDialog
                branch={branch}
                onClose={() => answer(null)}
                onDelete={answer}
            />
        ),
        null
    );

const askDirtySwitch = (
    store: GitModule,
    branch: string
): Promise<TDirtySwitchChoice | null> =>
    modals.ask<TDirtySwitchChoice | null>(
        (answer) => (
            <GitDirtySwitchDialog
                branch={branch}
                changeCount={store.changeCount}
                onClose={() => answer(null)}
                onChoose={answer}
            />
        ),
        null
    );

export const cleanBeforeSwitch = async (
    store: GitModule,
    branch: string
): Promise<boolean> => {
    if (!store.dirty) return true;
    const choice = await askDirtySwitch(store, branch);
    if (choice === 'discard') return (await store.discard()).ok;
    if (choice === 'commit') return commitChanges(store);
    return false;
};

export const openGitCommitDialog = (store: GitModule) => commitChanges(store);

export const openGitBranchDialog = (store: GitModule) =>
    modals.open((close) => <GitBranchDialog store={store} onClose={close} />);

export const openGitSettings = () =>
    router.navigate({ page: 'settings', section: 'git' });
