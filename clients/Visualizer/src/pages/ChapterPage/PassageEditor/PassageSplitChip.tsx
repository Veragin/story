import { Chip, Tooltip } from '@mui/material';
import CallSplitIcon from '@mui/icons-material/CallSplit';

type TProps = {
    split: boolean;
};

export const PassageSplitChip = ({ split }: TProps) =>
    split ? (
        <Tooltip
            title={_(
                'The AI may implement the description as several passages'
            )}
        >
            <Chip
                size="small"
                variant="outlined"
                icon={<CallSplitIcon />}
                label={_('Split')}
                data-flag="split"
            />
        </Tooltip>
    ) : null;
