import { observer } from 'mobx-react-lite';
import type { TStartPassageDto } from '@story/protocol';
import { FormMaybeCodeTextInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeTextInput';
import { ExecuteField } from './ExecuteField';
import { NextPassageField } from './NextPassageField';
import type { TFieldsProps } from './types';

export const StartFields = observer(
    ({
        draft,
        edit,
        diag,
        passageOptions,
        onOpenPassage,
        preamble,
    }: TFieldsProps<TStartPassageDto>) => (
        <>
            <FormMaybeCodeTextInput
                label={_('In-game description')}
                multiline
                value={draft.description}
                onChange={(v) =>
                    edit((d) => d.type === 'start' && (d.description = v ?? ''))
                }
                diagnostics={diag('description')}
                dataField="description"
            />
            <ExecuteField
                draft={draft}
                edit={edit}
                diag={diag}
                preamble={preamble}
            />
            <NextPassageField
                draft={draft}
                edit={edit}
                diag={diag}
                passageOptions={passageOptions}
                onOpenPassage={onOpenPassage}
            />
        </>
    )
);
