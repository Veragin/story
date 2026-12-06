import { observer } from 'mobx-react-lite';
import CloseIcon from '@mui/icons-material/Close';
import CodeIcon from '@mui/icons-material/Code';
import DeleteIcon from '@mui/icons-material/Delete';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import { DiagnosticsList } from '../../../features/resourceEditor/DiagnosticsList';
import { FormFields } from '../../../components/form/FormFields';
import { SaveControls } from '../../../features/resourceEditor/SaveControls';
import { Sidebar } from '../../../components/layout/Sidebar';
import { SidebarMeta } from '../../../components/layout/SidebarMeta';
import { SidebarToolbar } from '../../../components/layout/SidebarToolbar';
import type { TOption } from '../../../utils/option';
import { useLeaveGuard } from '../../../features/resourceEditor/useLeaveGuard';
import { DraftView } from './DraftView';
import { EditorModeToggle } from './EditorModeToggle';
import type { PassageEditorStore } from './PassageEditorStore';
import { PassageAlerts } from './PassageAlerts';
import { PassageFields } from './PassageFields';
import { PassageHeading } from './PassageHeading';
import { PassageNotesHint } from './PassageNotesHint';
import { PassageParents } from './PassageParents';
import { PassageReadyCheckbox } from './PassageReadyCheckbox';
import { PassageSplitChip } from './PassageSplitChip';
import type {
    TDiag,
    TOpenPassage,
    TPassageAi,
    TPassageCreator,
    TPassageParent,
} from './types';

type TProps = {
    store: PassageEditorStore;
    passageOptions: TOption[];
    passageCreator?: TPassageCreator;
    onOpenPassage: TOpenPassage;
    parents: TPassageParent[];
    finishOptions: TOption[];
    itemOptions: TOption[];
    ai: TPassageAi;
    onClose: () => void;
    onDelete: () => void;
    onEditSource: () => void;
    deleteBlocker?: string;
};

export const PassageEditor = observer(
    ({
        store,
        passageOptions,
        passageCreator,
        onOpenPassage,
        parents,
        finishOptions,
        itemOptions,
        ai,
        onClose,
        onDelete,
        onEditSource,
        deleteBlocker,
    }: TProps) => {
        const { draft, base, diagnosticIndex } = store;
        useLeaveGuard(store.resource, {
            label: _('Passage %s', base.passageId),
        });
        const diag: TDiag = (path) => diagnosticIndex.byField.get(path) ?? [];
        const edit: typeof store.edit = (fn) => store.edit(fn);

        return (
            <Sidebar label={_('Passage %s', base.passageId)}>
                <SidebarToolbar
                    start={
                        <>
                            <TooltipIconButton
                                title={deleteBlocker ?? _('Delete passage')}
                                icon={DeleteIcon}
                                tone="error"
                                disabled={
                                    store.resource.saving || !!deleteBlocker
                                }
                                onClick={onDelete}
                                data-action="delete"
                            />
                            <EditorModeToggle
                                value={store.mode}
                                onChange={store.setMode}
                            />
                            <TooltipIconButton
                                title={_('Edit raw file')}
                                icon={CodeIcon}
                                tone="inherit"
                                onClick={onEditSource}
                                data-action="edit-source"
                            />
                            <PassageReadyCheckbox
                                value={draft.isReady}
                                disabled={store.resource.saving}
                                onChange={(isReady) =>
                                    edit((d) => (d.isReady = isReady))
                                }
                            />
                            <PassageSplitChip split={draft.split} />
                        </>
                    }
                    end={
                        <>
                            <SaveControls store={store.resource} />
                            <TooltipIconButton
                                title={_('Close')}
                                icon={CloseIcon}
                                tone="inherit"
                                onClick={onClose}
                                data-action="close"
                            />
                        </>
                    }
                />
                <PassageHeading
                    draft={draft}
                    edit={edit}
                    onChangeType={store.changeType}
                />
                <DiagnosticsList diagnostics={diag('title')} />
                <SidebarMeta values={[base.passageId]} />
                <PassageParents
                    parents={parents}
                    isStart={base.type === 'start'}
                    onOpenPassage={onOpenPassage}
                />
                {store.mode === 'full' && (
                    <PassageNotesHint docComment={draft.docComment} />
                )}
                <PassageAlerts store={store} onClose={onClose} />
                {store.mode === 'draft' ? (
                    <DraftView
                        store={store}
                        diag={diag}
                        finishOptions={finishOptions}
                        ai={ai}
                        passageOptions={passageOptions}
                        passageCreator={passageCreator}
                        onOpenPassage={onOpenPassage}
                    />
                ) : (
                    <FormFields>
                        <PassageFields
                            draft={draft}
                            edit={edit}
                            diag={diag}
                            passageOptions={passageOptions}
                            passageCreator={passageCreator}
                            onOpenPassage={onOpenPassage}
                            finishOptions={finishOptions}
                            itemOptions={itemOptions}
                            preamble={base.preamble}
                        />
                    </FormFields>
                )}
            </Sidebar>
        );
    }
);
