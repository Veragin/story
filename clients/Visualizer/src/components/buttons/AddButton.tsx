import { styled } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { spacingCss } from '@story/ui';
import { TooltipIconButton } from './TooltipIconButton';

type TProps = {
    'label'?: string;
    'caption'?: string;
    'onClick'?: () => void;
    'disabled'?: boolean;
    'className'?: string;
    'data-action'?: string;
};

export const AddButton = ({
    label = _('Add'),
    caption,
    className,
    ...rest
}: TProps) => (
    <SRoot className={className}>
        <SIconButton {...rest} title={label} icon={AddIcon} tone="inherit" />
        {caption && <SCaption>{caption}</SCaption>}
    </SRoot>
);

const SRoot = styled('span')`
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: ${spacingCss(0.75)};
`;

const SIconButton = styled(TooltipIconButton)`
    padding: 3px;
    border: 1px solid ${({ theme }) => theme.palette.border.strong};
    border-radius: 8px;
    transition:
        border-color 120ms,
        background-color 120ms;

    &:hover {
        border-color: ${({ theme }) => theme.palette.primary.main};
    }

    &.Mui-disabled {
        border-color: ${({ theme }) => theme.palette.border.subtle};
    }
`;

const SCaption = styled('span')`
    color: ${({ theme }) => theme.palette.text.secondary};
    font-size: 0.875rem;
`;
