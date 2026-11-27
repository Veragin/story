import type { TInputProps } from '../../components/inputs/inputTypes';
import { StructureEditor } from './StructureEditor';
import type {
    TLiteralDraft,
    TStructureRow,
} from '../../domain/structure/structureRows';
import { FormField } from '../../components/form/FormField';
import {
    splitFormProps,
    type TFormInputProps,
} from '../../components/form/formProps';

type TProps = TFormInputProps<readonly TStructureRow[], TStructureRow[]> &
    Pick<TInputProps<unknown>, 'dataField'> & {
        literals?: TLiteralDraft;
    };

export const FormStructureEditor = (props: TProps) => {
    const { labelProps, inputProps } = splitFormProps({
        emptyValue: [],
        ...props,
    });
    return (
        <FormField {...labelProps}>
            {inputProps && <StructureEditor {...inputProps} />}
        </FormField>
    );
};
