import { observer } from 'mobx-react-lite';
import type { TFinishPassageDto } from '@story/protocol';
import { FormMaybeCodeAutocompleteInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeAutocompleteInput';
import type { TFieldsProps } from './types';

export const FinishTargetField = observer(
    ({
        draft,
        edit,
        diag,
        finishOptions,
    }: Pick<
        TFieldsProps<TFinishPassageDto>,
        'draft' | 'edit' | 'diag' | 'finishOptions'
    >) => (
        <FormMaybeCodeAutocompleteInput
            label={_('Next passage (another chapter)')}
            value={draft.nextPassageId}
            onChange={(v) =>
                edit(
                    (d) =>
                        d.type === 'finish' &&
                        v !== undefined &&
                        (d.nextPassageId = v)
                )
            }
            options={finishOptions}
            placeholder="<chapter>-<character>-<local>"
            diagnostics={diag('nextPassageId')}
            dataField="nextPassageId"
        />
    )
);
