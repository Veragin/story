import { Alert } from '@mui/material';
import type { TDroppedTargets } from './PassageEditorStore';

type TProps = {
    dropped: TDroppedTargets | null;
};

const droppedMessage = ({ from, targets }: TDroppedTargets): string => {
    switch (from) {
        case 'screen':
            return _(
                '%d choices were dropped; switch back before saving to restore them',
                targets.length
            );
        case 'redirect':
            return _(
                '%d redirects were dropped; switch back before saving to restore them',
                targets.length
            );
        case 'linear':
        case 'start':
        case 'finish':
            return _(
                'The next passage was dropped; switch back before saving to restore it'
            );
    }
};

export const DroppedTargetsNotice = ({ dropped }: TProps) =>
    dropped ? (
        <Alert severity="warning" data-notice="dropped-targets">
            {droppedMessage(dropped)}
        </Alert>
    ) : null;
