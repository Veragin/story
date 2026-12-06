import { styled, Tooltip } from '@mui/material';
import { Checkbox } from '../../../components/inputs/Checkbox';

type TProps = {
    value: boolean;
    disabled?: boolean;
    onChange: (split: boolean) => void;
};

export const PassageSplitCheckbox = ({ value, disabled, onChange }: TProps) => (
    <Tooltip
        title={_('The AI may implement the description as several passages')}
        describeChild
    >
        <SLabel>
            <Checkbox
                value={value}
                onChange={onChange}
                disabled={disabled}
                ariaLabel={_('Split')}
                dataField="split"
            />
            {_('Split')}
        </SLabel>
    </Tooltip>
);

const SLabel = styled('label')`
    display: inline-flex;
    align-items: center;
    font-size: ${({ theme }) => theme.typography.body2.fontSize};
    cursor: pointer;
`;
