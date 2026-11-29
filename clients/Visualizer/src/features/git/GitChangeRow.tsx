import { styled, Typography } from '@mui/material';
import { DifferenceOutlined } from '@mui/icons-material';
import { spacingCss } from '@story/ui';
import { Checkbox } from '../../components/inputs/Checkbox';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';

type TProps = {
    path: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
    onShowChanges: () => void;
};

export const GitChangeRow = ({
    path,
    checked,
    disabled,
    onChange,
    onShowChanges,
}: TProps) => (
    <SRow data-path={path}>
        <SLabel>
            <Checkbox
                value={checked}
                onChange={onChange}
                disabled={disabled}
                ariaLabel={path}
            />
            <SPath variant="body2">{path}</SPath>
        </SLabel>
        <TooltipIconButton
            title={_('Show changes')}
            icon={DifferenceOutlined}
            onClick={onShowChanges}
            data-action="show-changes"
        />
    </SRow>
);

const SRow = styled('div')`
    display: flex;
    align-items: center;
    gap: ${spacingCss(0.5)};
`;

const SLabel = styled('label')`
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: ${spacingCss(0.5)};
    cursor: pointer;
`;

const SPath = styled(Typography)`
    font-family: monospace;
    word-break: break-all;
`;
