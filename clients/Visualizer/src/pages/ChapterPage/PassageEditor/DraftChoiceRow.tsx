import type { TLinkDto } from '@story/protocol';
import { DeleteButton } from '../../../components/buttons/DeleteButton';
import { HintText } from '../../../components/feedback/HintText';
import { FormMaybeCodeTextInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeTextInput';
import { ConditionalChip } from './ConditionalChip';
import type { TDraftChoice } from './draftChoices';
import { setField } from './listUtils';
import { createTargetOption } from './passageFromText';
import { PassageTargetInput } from './PassageTargetInput';
import { SChoice, SSpacer, STitleRow } from './styles';
import type { TDiag, TOptionsProps } from './types';

type TProps = Omit<TOptionsProps, 'itemOptions'> & {
    draftChoice: TDraftChoice;
    index: number;
    onChange: (choice: TLinkDto) => void;
    onRemove: () => void;
    diag: TDiag;
};

export const DraftChoiceRow = ({
    draftChoice: { choice, itemIndex, linkIndex, condition },
    index,
    onChange,
    onRemove,
    diag,
    passageOptions,
    passageCreator,
    onOpenPassage,
}: TProps) => {
    const path = `body.${itemIndex}.links.${linkIndex}`;
    const set = <K extends keyof TLinkDto>(key: K, value: TLinkDto[K]) =>
        onChange(setField(choice, key, value));
    return (
        <SChoice data-draft-choice={path}>
            <STitleRow>
                <HintText>{_('Choice %d', index + 1)}</HintText>
                <ConditionalChip condition={condition} />
                <SSpacer />
                <DeleteButton
                    iconOnly
                    label={_('Remove choice %d', index + 1)}
                    data-action="remove-choice"
                    onClick={onRemove}
                />
            </STitleRow>
            <FormMaybeCodeTextInput
                label={_('Text')}
                value={choice.text}
                onChange={(v) => set('text', v ?? '')}
                diagnostics={diag(`${path}.text`)}
                dataField={`${path}.text`}
            />
            <PassageTargetInput
                label={_('Target passage')}
                value={choice.passageId}
                onChange={(v) => set('passageId', v ?? '')}
                options={passageOptions}
                {...createTargetOption(passageCreator, choice.text)}
                diagnostics={diag(`${path}.passageId`)}
                dataField={`${path}.passageId`}
                onOpenPassage={onOpenPassage}
            />
        </SChoice>
    );
};
