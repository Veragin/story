import { Link, styled } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { spacingCss } from '@story/ui';
import {
    isCode,
    type TChapterChildDto,
    type TDiagnosticDto,
    type TMaybeCode,
} from '@story/protocol';
import { DeleteButton } from '../../../components/buttons/DeleteButton';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import { FieldDiagnostics } from '../../../components/form/FieldDiagnostics';
import { FormMaybeCodeTextInput } from '../../valueEditors/maybeCode/FormMaybeCodeTextInput';

type TProps = {
    child: TChapterChildDto;
    title: string | undefined;
    path: string;
    expanded: boolean;
    hasError: boolean;
    diagnostics: readonly TDiagnosticDto[];
    conditionDiagnostics: readonly TDiagnosticDto[];
    disabled?: boolean;
    onToggle: () => void;
    onRemove: () => void;
    onChange: (child: TChapterChildDto) => void;
    onOpen?: () => void;
};

const textOf = (value: TMaybeCode<string>) =>
    isCode(value) ? value.code : value;

export const ChildChapterRow = ({
    child,
    title,
    path,
    expanded,
    hasError,
    diagnostics,
    conditionDiagnostics,
    disabled,
    onToggle,
    onRemove,
    onChange,
    onOpen,
}: TProps) => {
    const condition = textOf(child.condition).trim();
    const name = title ?? textOf(child.chapterId);
    const toggleLabel = expanded ? _('Collapse child') : _('Expand child');
    return (
        <SChild
            data-child={textOf(child.chapterId)}
            data-expanded={expanded ? 'true' : undefined}
        >
            <SRow data-error={hasError ? 'true' : undefined}>
                <STitle data-missing={title ? undefined : 'true'}>
                    {onOpen ? (
                        <Link
                            component="button"
                            type="button"
                            underline="hover"
                            data-action="open-child"
                            onClick={onOpen}
                        >
                            {name}
                        </Link>
                    ) : (
                        name
                    )}
                </STitle>
                <SCondition onClick={hasError ? undefined : onToggle}>
                    {condition === '' ? (
                        <SNoCondition>{_('(no condition)')}</SNoCondition>
                    ) : (
                        condition
                    )}
                </SCondition>
                <TooltipIconButton
                    title={
                        hasError
                            ? _('The child has errors: it stays open')
                            : toggleLabel
                    }
                    icon={expanded ? ExpandLessIcon : ExpandMoreIcon}
                    aria-expanded={expanded}
                    data-action="toggle-child"
                    disabled={hasError}
                    onClick={onToggle}
                />
                <DeleteButton
                    iconOnly
                    label={_('Remove child')}
                    disabled={disabled}
                    data-action="remove-child"
                    onClick={onRemove}
                />
            </SRow>
            {expanded && (
                <SEditor>
                    <FieldDiagnostics diagnostics={diagnostics} />
                    <FormMaybeCodeTextInput
                        label={_('Condition')}
                        multiline
                        placeholder={_('How does the player get here?')}
                        value={child.condition}
                        onChange={(next) =>
                            onChange({ ...child, condition: next ?? '' })
                        }
                        diagnostics={conditionDiagnostics}
                        disabled={disabled}
                        dataField={`${path}.condition`}
                    />
                </SEditor>
            )}
        </SChild>
    );
};

const SChild = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
`;

const SRow = styled('div')`
    display: flex;
    align-items: center;
    gap: ${spacingCss(0.75)};
    min-width: 0;
    font-size: ${({ theme }) => theme.typography.body2.fontSize};
    &[data-error='true'] {
        color: ${({ theme }) => theme.palette.error.main};
    }
`;

const STitle = styled('span')`
    flex: none;
    max-width: 50%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    & > button {
        font-size: inherit;
    }
    &[data-missing='true'] {
        font-family: monospace;
        color: ${({ theme }) => theme.palette.error.main};
    }
`;

const SCondition = styled('span')`
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
    color: ${({ theme }) => theme.palette.text.secondary};
`;

const SNoCondition = styled('span')`
    font-style: italic;
    color: ${({ theme }) => theme.palette.text.disabled};
`;

const SEditor = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
    padding-left: ${spacingCss(1.25)};
`;
