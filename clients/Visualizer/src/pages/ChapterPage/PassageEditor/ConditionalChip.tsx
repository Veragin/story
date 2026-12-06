import { Chip, Tooltip } from '@mui/material';

type TProps = {
    condition: string | null;
};

export const ConditionalChip = ({ condition }: TProps) =>
    condition === null ? null : (
        <Tooltip title={_('Only when: %s', condition)}>
            <Chip
                size="small"
                variant="outlined"
                label={_('conditional')}
                data-chip="conditional"
            />
        </Tooltip>
    );
