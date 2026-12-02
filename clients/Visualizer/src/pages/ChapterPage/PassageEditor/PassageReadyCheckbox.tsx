import { Tooltip } from '@mui/material';
import { Checkbox } from '../../../components/inputs/Checkbox';

type TProps = {
    value: boolean;
    disabled?: boolean;
    onChange: (isReady: boolean) => void;
};

export const PassageReadyCheckbox = ({ value, disabled, onChange }: TProps) => (
    <Tooltip title={_('Mark the passage as finished')} describeChild>
        <Checkbox
            value={value}
            onChange={onChange}
            disabled={disabled}
            ariaLabel={_('Ready')}
            dataField="isReady"
        />
    </Tooltip>
);
