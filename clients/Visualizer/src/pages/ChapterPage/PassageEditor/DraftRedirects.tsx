import type { TRedirectItemDto } from '@story/protocol';
import { DeleteButton } from '../../../components/buttons/DeleteButton';
import { HintText } from '../../../components/feedback/HintText';
import { FormSection } from '../../../components/form/FormSection';
import { ConditionalChip } from './ConditionalChip';
import { conditionOf } from './draftChoices';
import { replaceAt } from './listUtils';
import { PassageTargetInput } from './PassageTargetInput';
import { SAddButton, SChoice, SSpacer, STitleRow } from './styles';
import type { TListProps } from './types';

export const DraftRedirects = ({
    items,
    onChange,
    diag,
    passageOptions,
    onOpenPassage,
}: Omit<TListProps<TRedirectItemDto>, 'itemOptions'>) => (
    <FormSection title={_('Redirects')}>
        {items.map((item, i) => (
            <SChoice key={i} data-draft-redirect={`body.${i}`}>
                <STitleRow>
                    <HintText>{_('Redirect %d', i + 1)}</HintText>
                    <ConditionalChip condition={conditionOf(item)} />
                    <SSpacer />
                    <DeleteButton
                        iconOnly
                        label={_('Remove redirect %d', i + 1)}
                        data-action="remove-redirect"
                        onClick={() =>
                            onChange(items.filter((_item, j) => j !== i))
                        }
                    />
                </STitleRow>
                <PassageTargetInput
                    label={_('Redirect to')}
                    value={item.redirect}
                    onChange={(v) =>
                        v !== undefined &&
                        onChange(replaceAt(items, i, { ...item, redirect: v }))
                    }
                    options={passageOptions}
                    diagnostics={diag(`body.${i}.redirect`)}
                    dataField={`body.${i}.redirect`}
                    onOpenPassage={onOpenPassage}
                />
            </SChoice>
        ))}
        <SAddButton
            label={_('Add redirect')}
            caption={_('Add redirect')}
            data-action="add-redirect"
            onClick={() =>
                onChange([
                    ...items,
                    { condition: { code: 'true' }, redirect: '' },
                ])
            }
        />
    </FormSection>
);
