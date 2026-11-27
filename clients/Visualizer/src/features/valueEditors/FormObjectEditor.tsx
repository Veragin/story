import { createFormInput } from '../../components/form/createFormInput';
import { ObjectEditor } from './ObjectEditor/ObjectEditor';
import { ActionsWithViewToggle } from './ObjectEditor/ActionsWithViewToggle';

export const FormObjectEditor = createFormInput(
    ObjectEditor,
    {},
    {
        inputOverrides: { hideViewToggle: true },
        actions: ({ actions }, input) => (
            <ActionsWithViewToggle actions={actions} toggle={input} />
        ),
    }
);
