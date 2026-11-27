import { DEFAULT_DELTA_TIME } from '../../../domain/values/deltaTime';
import { createFormInput } from '../../../components/form/createFormInput';
import { MaybeCodeDeltaTimeInput } from './MaybeCodeDeltaTimeInput';

export const FormMaybeCodeDeltaTimeInput = createFormInput(
    MaybeCodeDeltaTimeInput,
    DEFAULT_DELTA_TIME
);
