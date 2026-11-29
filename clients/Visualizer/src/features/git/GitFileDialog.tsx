import { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Alert, styled } from '@mui/material';
import { DifferenceOutlined, EditOutlined } from '@mui/icons-material';
import { spacingCss } from '@story/ui';
import { modals } from '../../shell/modals';
import { AppDialog } from '../../components/dialog/AppDialog';
import { DialogButtons } from '../../components/dialog/DialogButtons';
import { ErrorAlert } from '../../components/feedback/ErrorAlert';
import { LoadingState } from '../../components/feedback/LoadingState';
import { CodeEditor } from '../../components/code/CodeEditor';
import {
    ViewToggle,
    type TViewToggleOption,
} from '../../components/buttons/ViewToggle';
import { ConflictAlert } from '../resourceEditor/ConflictAlert';
import { GitDiffView } from './GitDiffView';
import { GitFileStore, type TGitFileView } from './GitFileStore';
import type { GitModule } from '../../modules/GitModule/GitModule';

type TProps = {
    git: GitModule;
    path: string;
    onClose: () => void;
};

export const GitFileDialog = observer(({ git, path, onClose }: TProps) => {
    const [store] = useState(() => new GitFileStore({ git, path }));
    useEffect(() => void store.load(), [store]);

    const close = async () => {
        if (
            store.dirty &&
            !(await modals.confirm({
                title: _('Discard your changes?'),
                message: _('The file has unsaved changes.'),
                danger: true,
                confirmLabel: _('Discard'),
            }))
        ) {
            return;
        }
        onClose();
    };

    const viewOptions: readonly TViewToggleOption<TGitFileView>[] = [
        { value: 'diff', icon: DifferenceOutlined, label: _('Changes') },
        {
            value: 'edit',
            icon: EditOutlined,
            label: _('Edit'),
            disabled: !store.editable,
            tooltip: store.editable
                ? _('Edit')
                : _('A deleted, binary or very large file cannot be edited'),
        },
    ];

    const { file, stale } = store;
    const editing = store.view === 'edit' && store.editable;

    return (
        <AppDialog
            size="lg"
            title={<SPath>{path}</SPath>}
            titleActions={
                <ViewToggle
                    options={viewOptions}
                    value={store.view}
                    onChange={store.setView}
                    ariaLabel={_('View')}
                />
            }
            onClose={() => void close()}
            onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    void store.save();
                }
            }}
            actions={
                editing ? (
                    <DialogButtons
                        onClose={() => void close()}
                        onConfirm={() => void store.save()}
                        cancelLabel={store.dirty ? _('Discard') : _('Close')}
                        label={_('Save')}
                        busyLabel={_('Saving…')}
                        busy={store.saving}
                        disabled={!store.dirty || stale !== null}
                    />
                ) : (
                    <DialogButtons closeOnly onClose={() => void close()} />
                )
            }
        >
            <SBody>
                {stale && (
                    <ConflictAlert
                        deleted={!stale.current}
                        what={_('file')}
                        onReload={
                            stale.current ? () => store.reload() : undefined
                        }
                        onKeepMine={
                            stale.current ? () => store.keepMine() : undefined
                        }
                    />
                )}
                <ErrorAlert error={store.saveError ?? store.loadError} />
                {store.dirty && !editing && (
                    <Alert severity="info">
                        {_(
                            'The changes below do not include your unsaved edits.'
                        )}
                    </Alert>
                )}
                {!file ? (
                    !store.loadError && <LoadingState />
                ) : editing ? (
                    <SEditor>
                        <CodeEditor
                            value={store.text}
                            onChange={store.setText}
                            height="100%"
                            autoFocus
                            readOnly={store.saving}
                            ariaLabel={_('File content')}
                        />
                    </SEditor>
                ) : (
                    <GitDiffView diff={file.diff} />
                )}
            </SBody>
        </AppDialog>
    );
});

const SBody = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(1)};
    height: 70vh;
`;

const SEditor = styled('div')`
    flex: 1;
    min-height: 0;
`;

const SPath = styled('span')`
    font-family: monospace;
    word-break: break-all;
`;
