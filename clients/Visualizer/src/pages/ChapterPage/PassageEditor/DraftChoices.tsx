import type { TBodyItemDto } from '@story/protocol';
import { FormSection } from '../../../components/form/FormSection';
import { DraftChoiceRow } from './DraftChoiceRow';
import {
    addChoice,
    draftChoicesOf,
    hasCodeChoices,
    removeChoice,
    updateChoice,
} from './draftChoices';
import { FullModeHint } from './FullModeHint';
import { NewChoiceInput } from './NewChoiceInput';
import type { TListProps } from './types';

type TProps = Omit<TListProps<TBodyItemDto>, 'itemOptions'> & {
    onShowFull: () => void;
};

export const DraftChoices = ({
    items,
    onChange,
    diag,
    passageOptions,
    passageCreator,
    onOpenPassage,
    onShowFull,
}: TProps) => (
    <FormSection title={_('Choices')}>
        {draftChoicesOf(items).map((draftChoice, i) => (
            <DraftChoiceRow
                key={`${draftChoice.itemIndex}.${draftChoice.linkIndex}`}
                draftChoice={draftChoice}
                index={i}
                onChange={(choice) =>
                    onChange(updateChoice(items, draftChoice, choice))
                }
                onRemove={() => onChange(removeChoice(items, draftChoice))}
                diag={diag}
                passageOptions={passageOptions}
                passageCreator={passageCreator}
                onOpenPassage={onOpenPassage}
            />
        ))}
        {hasCodeChoices(items) && (
            <FullModeHint
                message={_('Some choices are code.')}
                onShowFull={onShowFull}
            />
        )}
        <NewChoiceInput
            passageOptions={passageOptions}
            passageCreator={passageCreator}
            onAdd={(choice) => onChange(addChoice(items, choice))}
        />
    </FormSection>
);
