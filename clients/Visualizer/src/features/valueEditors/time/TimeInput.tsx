import type { TInputProps } from '../../../components/inputs/inputTypes';
import { TextInput } from '../../../components/inputs/TextInput';

export const TimeInput = (props: TInputProps<string>) => (
    <TextInput {...props} placeholder="2.1. 8:00" />
);
