import { createFormInput } from '../../components/form/createFormInput';
import { FunctionEditor } from './FunctionEditor';

type TEmptyCode = { emptyCode?: string };

export const FormFunctionEditor = createFormInput(
    FunctionEditor,
    ({ emptyCode = '' }: TEmptyCode) => ({ code: emptyCode }),
    { wrap: false }
);
