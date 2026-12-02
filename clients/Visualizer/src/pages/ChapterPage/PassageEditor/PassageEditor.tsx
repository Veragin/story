import { observer } from 'mobx-react-lite';
import CloseIcon from '@mui/icons-material/Close';
import CodeIcon from '@mui/icons-material/Code';
import DeleteIcon from '@mui/icons-material/Delete';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import { DiagnosticsList } from '../../../features/resourceEditor/DiagnosticsList';
import { FormFields } from '../../../components/form/FormFields';
import { FormDescriptionInput } from '../../../components/form/FormDescriptionInput';
import { SaveControls } from '../../../features/resourceEditor/SaveControls';
import { Sidebar } from '../../../components/layout/Sidebar';
import { SidebarMeta } from '../../../components/layout/SidebarMeta';
import { SidebarToolbar } from '../../../components/layout/SidebarToolbar';
import type { TOption } from '../../../utils/option';
import { useLeaveGuard } from '../../../features/resourceEditor/useLeaveGuard';
import type { PassageEditorStore } from './PassageEditorStore';
import { PassageAlerts } from './PassageAlerts';
import { PassageFields } from './PassageFields';
import { PassageHeading } from './PassageHeading';
import { PassageReadyCheckbox } from './PassageReadyCheckbox';
import type { TDiag, TPassageCreator } from './types';

type TProps = {
    store: PassageEditorStore;
    passageOptions: TOption[];
    passageCreator?: TPassageCreator;
    finishOptions: TOption[];
    itemOptions: TOption[];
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
        finishOptions,
        itemOptions,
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
                <PassageHeading draft={draft} edit={edit} />
                <DiagnosticsList diagnostics={diag('title')} />
                <SidebarMeta values={[base.passageId]} />
                <FormDescriptionInput
                    label={_('Description')}
                    value={draft.docComment ?? ''}
                    onChange={(docComment) =>
                        edit((d) => (d.docComment = docComment ?? ''))
                    }
                />
                <PassageAlerts store={store} onClose={onClose} />

                <FormFields>
                    <PassageFields
                        draft={draft}
                        edit={edit}
                        diag={diag}
                        passageOptions={passageOptions}
                        passageCreator={passageCreator}
                        finishOptions={finishOptions}
                        itemOptions={itemOptions}
                        preamble={base.preamble}
                    />
                </FormFields>
            </Sidebar>
        );
    }
);
