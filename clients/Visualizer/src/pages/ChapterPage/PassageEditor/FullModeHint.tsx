import { Button } from '@mui/material';
import { HintText } from '../../../components/feedback/HintText';

type TProps = {
    message: string;
    onShowFull: () => void;
};

export const FullModeHint = ({ message, onShowFull }: TProps) => (
    <HintText data-full-mode-hint>
        {message}{' '}
        <Button size="small" data-action="edit-in-full" onClick={onShowFull}>
            {_('Edit in Full mode')}
        </Button>
    </HintText>
);
