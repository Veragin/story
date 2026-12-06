import { observer } from 'mobx-react-lite';
import type { TLinearPassageDto } from '@story/protocol';
import { FormMaybeCodeTextInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeTextInput';
import { ExecuteField } from './ExecuteField';
import { IllustrationFields } from './IllustrationFields';
import { NextPassageField } from './NextPassageField';
import type { TFieldsProps } from './types';

export const LinearFields = observer(
    ({
        draft,
        edit,
        diag,
        passageOptions,
        onOpenPassage,
        preamble,
    }: TFieldsProps<TLinearPassageDto>) => (
        <>
            <FormMaybeCodeTextInput
                label={_('Body')}
                multiline
                value={draft.body}
                onChange={(v) =>
                    edit((d) => d.type === 'linear' && (d.body = v ?? ''))
                }
                diagnostics={diag('body')}
                dataField="body"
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
            <IllustrationFields draft={draft} edit={edit} diag={diag} />
        </>
    )
);
