import { observer } from 'mobx-react-lite';
import { styled } from '@mui/material';
import { FormDescriptionInput } from '../../../components/form/FormDescriptionInput';
import { FormFields } from '../../../components/form/FormFields';
import type { TOption } from '../../../utils/option';
import { DraftTargets } from './DraftTargets';
import { ImplementWithAiButton } from './ImplementWithAiButton';
import type { PassageEditorStore } from './PassageEditorStore';
import { PassageSplitCheckbox } from './PassageSplitCheckbox';
import type { TDiag, TOptionsProps, TPassageAi } from './types';

const DESCRIPTION_MIN_ROWS = 8;

type TProps = Omit<TOptionsProps, 'itemOptions'> & {
    store: PassageEditorStore;
    diag: TDiag;
    finishOptions: TOption[];
    ai: TPassageAi;
};

export const DraftView = observer(
    ({
        store,
        diag,
        finishOptions,
        ai,
        passageOptions,
        passageCreator,
        onOpenPassage,
    }: TProps) => {
        const { draft, edit } = store;
        const saving = store.resource.saving;
        return (
            <FormFields>
                <FormDescriptionInput
                    label={_('Description')}
                    value={draft.docComment}
                    onChange={(docComment) =>
                        edit((d) => (d.docComment = docComment ?? ''))
                    }
                    minRows={DESCRIPTION_MIN_ROWS}
                />
                <DraftTargets
                    draft={draft}
                    edit={edit}
                    diag={diag}
                    passageOptions={passageOptions}
                    passageCreator={passageCreator}
                    onOpenPassage={onOpenPassage}
                    finishOptions={finishOptions}
                    onShowFull={() => store.setMode('full')}
                />
                {ai.available && ai.enabled && (
                    <SAiRow data-draft-ai-row>
                        <PassageSplitCheckbox
                            value={draft.split}
                            disabled={saving}
                            onChange={(split) => edit((d) => (d.split = split))}
                        />
                        <ImplementWithAiButton
                            ai={ai}
                            passageId={store.passageId}
                            description={draft.docComment}
                            saving={saving}
                            save={store.save}
                        />
                    </SAiRow>
                )}
            </FormFields>
        );
    }
);

const SAiRow = styled('div')`
    display: flex;
    align-items: center;
    justify-content: space-between;
`;
