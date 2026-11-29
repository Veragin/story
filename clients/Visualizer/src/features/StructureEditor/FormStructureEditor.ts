import { createFormInput } from '../../components/form/createFormInput';
import { StructureEditor } from './StructureEditor';

export const FormStructureEditor = createFormInput(StructureEditor, [], {
    wrap: false,
});
