import { DescriptionInput } from '../inputs/DescriptionInput';
import { createFormInput } from './createFormInput';

export const FormDescriptionInput = createFormInput(DescriptionInput, '', {
    wrap: false,
});
