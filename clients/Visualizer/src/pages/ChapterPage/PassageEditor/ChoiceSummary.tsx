import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import type { TLinkDto } from '@story/protocol';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import { DeleteButton } from '../../../components/buttons/DeleteButton';
import type { TOption } from '../../../utils/option';
import { choiceSummary } from './choiceSummary';
import { existingTarget } from './existingTarget';
import { OpenPassageButton } from './OpenPassageButton';
import { SummaryParts } from './SummaryParts';
import type { TOpenPassage } from './types';

type TProps = {
    choice: TLinkDto;
    itemOptions: TOption[];
    passageOptions: TOption[];
    expanded: boolean;
    onToggle: () => void;
    onRemove: () => void;
    onOpenPassage: TOpenPassage;
    hasError: boolean;
};

export const ChoiceSummary = ({
    choice,
    itemOptions,
    passageOptions,
    expanded,
    onToggle,
    onRemove,
    onOpenPassage,
    hasError,
}: TProps) => {
    const { text, details } = choiceSummary(choice, itemOptions);
    const toggleLabel = expanded ? _('Collapse choice') : _('Expand choice');
    return (
        <SRow data-error={hasError ? 'true' : undefined}>
            <SLine onClick={hasError ? undefined : onToggle}>
                {text.length > 0 ? (
                    <SText>
                        <SummaryParts parts={text} />
                    </SText>
                ) : (
                    <SNoText>{_('(no text)')}</SNoText>
                )}
                {details.length > 0 && (
                    <>
                        {' '}
                        <SDetails>
                            <SummaryParts parts={details} />
                        </SDetails>
                    </>
                )}
            </SLine>
            <OpenPassageButton
                target={existingTarget(choice.passageId, passageOptions)}
                onOpenPassage={onOpenPassage}
            />
            <TooltipIconButton
                title={
                    hasError
                        ? _('The choice has errors: it stays open')
                        : toggleLabel
                }
                icon={expanded ? ExpandLessIcon : ExpandMoreIcon}
                aria-expanded={expanded}
                data-action="toggle-choice"
                disabled={hasError}
                onClick={onToggle}
            />
            <DeleteButton
                iconOnly
                label={_('Remove choice')}
                onClick={onRemove}
            />
        </SRow>
    );
};

const SRow = styled('div')`
    display: flex;
    align-items: center;
    gap: ${spacingCss(0.25)};
    &[data-error='true'] {
        color: ${({ theme }) => theme.palette.error.main};
    }
`;

const SLine = styled('div')`
    flex: 1;
    min-width: 0;
    font-size: ${({ theme }) => theme.typography.body2.fontSize};
    line-height: 1.4;
    cursor: pointer;
    word-break: break-word;
`;

const SText = styled('span')`
    font-weight: 500;
`;

const SNoText = styled('span')`
    font-style: italic;
    color: ${({ theme }) => theme.palette.text.disabled};
`;

const SDetails = styled('span')`
    color: ${({ theme }) => theme.palette.text.secondary};
`;
