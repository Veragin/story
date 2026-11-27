import { memo, type ReactNode } from 'react';
import type { TMaybeCode, TTypeRef, TValue } from '@story/protocol';
import { ArrayEditor } from './ArrayEditor';
import type { TDiagnosticsOf } from '../../components/inputs/inputTypes';
import { FormField } from '../../components/form/FormField';
import {
    splitFormProps,
    type TFormInputProps,
} from '../../components/form/formProps';

type TProps = TFormInputProps<TMaybeCode<TValue[]>, TValue[]> & {
    itemType?: TTypeRef;
    renderItem?: (
        item: TValue,
        onChange: (value: TValue) => void,
        index: number
    ) => ReactNode;
    diagnosticsOf?: TDiagnosticsOf;
    newItem?: () => TValue;
};

export const FormArrayEditor = memo((props: TProps) => {
    const { labelProps, inputProps } = splitFormProps({
        emptyValue: [],
        ...props,
    });
    return (
        <FormField {...labelProps}>
            {inputProps && <ArrayEditor {...inputProps} />}
        </FormField>
    );
});
