import { observer } from 'mobx-react-lite';
import {
    isValueRecord,
    typeDefault,
    type TTypeRef,
    type TValue,
} from '@story/protocol';
import { FormField } from '../../components/form/FormField';
import {
    splitFormProps,
    type TFormInputProps,
} from '../../components/form/formProps';
import type { TDiagnosticsOf } from '../../components/inputs/inputTypes';
import { useTypeContext } from '../../domain/structure/structureContext';
import { toMaybeCode } from '../../domain/values/valueSource';
import { ActionsWithViewToggle } from './ObjectEditor/ActionsWithViewToggle';
import { ValueEditor } from './ValueEditor';

type TProps = TFormInputProps<TValue> & {
    type: TTypeRef;
    diagnosticsOf?: TDiagnosticsOf;
};

export const FormValueEditor = observer(({ actions, ...props }: TProps) => {
    const context = useTypeContext();
    const { labelProps, inputProps } = splitFormProps({
        emptyValue: typeDefault(props.type, context),
        ...props,
    });
    const toggle =
        inputProps && props.type.t === 'object'
            ? {
                  ...inputProps,
                  value: toMaybeCode(inputProps.value, isValueRecord),
              }
            : null;
    return (
        <FormField
            {...labelProps}
            actions={
                <ActionsWithViewToggle actions={actions} toggle={toggle} />
            }
        >
            {/* the toggle sits in the field's label row instead */}
            {inputProps && <ValueEditor {...inputProps} hideViewToggle />}
        </FormField>
    );
});
