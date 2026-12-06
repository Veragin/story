import type { ComponentProps } from 'react';
import { FormMaybeCodeAutocompleteInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeAutocompleteInput';
import { existingTarget } from './existingTarget';
import { OpenPassageButton } from './OpenPassageButton';
import type { TOpenPassage } from './types';

type TProps = ComponentProps<typeof FormMaybeCodeAutocompleteInput> & {
    onOpenPassage: TOpenPassage;
};

export const PassageTargetInput = ({ onOpenPassage, ...props }: TProps) => (
    <FormMaybeCodeAutocompleteInput
        {...props}
        actions={
            <OpenPassageButton
                target={existingTarget(props.value, props.options)}
                onOpenPassage={onOpenPassage}
            />
        }
    />
);
