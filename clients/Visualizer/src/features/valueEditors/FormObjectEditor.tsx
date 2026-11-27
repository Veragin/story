import { memo } from 'react';
import type { TFieldDesc, TMaybeCode, TValueRecord } from '@story/protocol';
import { FormField } from '../../components/form/FormField';
import {
    splitFormProps,
    type TFormInputProps,
} from '../../components/form/formProps';
import type { TDiagnosticsOf } from '../../components/inputs/inputTypes';
import { ObjectEditor } from './ObjectEditor/ObjectEditor';
import { useViewToggle } from './ObjectEditor/useViewToggle';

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
    const view = useViewToggle(actions, inputProps);
    return (
        <FormField {...labelProps} actions={view.actions}>
            {inputProps && (
                <ObjectEditor
                    {...inputProps}
                    hideViewToggle={view.hideViewToggle}
                />
            )}
        </FormField>
    );
});
