import { observer } from 'mobx-react-lite';
import type { TPassageDto, TSequentialPassageDto } from '@story/protocol';
import { PassageTargetInput } from './PassageTargetInput';
import type { TFieldsProps } from './types';

const isSequential = (d: TPassageDto): d is TSequentialPassageDto =>
    d.type === 'start' || d.type === 'linear';

export const NextPassageField = observer(
    ({
        draft,
        edit,
        diag,
        passageOptions,
        onOpenPassage,
    }: Pick<
        TFieldsProps<TSequentialPassageDto>,
        'draft' | 'edit' | 'diag' | 'passageOptions' | 'onOpenPassage'
    >) => (
        <PassageTargetInput
            label={_('Next passage')}
            value={draft.nextPassageId}
            onChange={(v) =>
                edit(
                    (d) =>
                        isSequential(d) &&
                        v !== undefined &&
                        (d.nextPassageId = v)
                )
            }
            options={passageOptions}
            onOpenPassage={onOpenPassage}
            // can be added but not removed again
            optional={draft.nextPassageId === undefined}
            diagnostics={diag('nextPassageId')}
            dataField="nextPassageId"
        />
    )
);
