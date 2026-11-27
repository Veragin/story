import { memo } from 'react';
import type { TFieldDesc, TMaybeCode, TValueRecord } from '@story/protocol';
import { FormField } from '../../components/form/FormField';
import {
    splitFormProps,
    type TFormInputProps,
} from '../../components/form/formProps';
import type { TDiagnosticsOf } from '../../components/inputs/inputTypes';
import { ObjectEditor } from './ObjectEditor/ObjectEditor';
import { ActionsWithViewToggle } from './ObjectEditor/ActionsWithViewToggle';

type TProps = TFormInputProps<TMaybeCode<TValueRecord>> & {
    fields?: readonly TFieldDesc[];
    allowCustomFields?: boolean;
    diagnosticsOf?: TDiagnosticsOf;
};

export const FormObjectEditor = memo(({ actions, ...props }: TProps) => {
    const { labelProps, inputProps } = splitFormProps({
        emptyValue: {},
        ...props,
    });
    return (
        <FormField
            {...labelProps}
            actions={
                <ActionsWithViewToggle actions={actions} toggle={inputProps} />
            }
        >
            {/* the toggle sits in the field's label row instead */}
            {inputProps && <ObjectEditor {...inputProps} hideViewToggle />}
        </FormField>
    );
});
