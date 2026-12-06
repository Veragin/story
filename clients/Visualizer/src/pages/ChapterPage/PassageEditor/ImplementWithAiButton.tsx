import { observer } from 'mobx-react-lite';
import { Button, Tooltip } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { implementFromDescriptionCommand } from '../../../modules/AiModule/aiPrompts';
import type { TPassageAi } from './types';

type TProps = {
    ai: TPassageAi;
    passageId: string;
    description: string;
    saving: boolean;
    save: () => Promise<boolean>;
};

const disabledReason = (ai: TPassageAi, description: string): string | null => {
    if (description.trim() === '') return _('Write a description first');
    if (ai.locked) return _('The AI agent cannot take a request now');
    return null;
};

export const ImplementWithAiButton = observer(
    ({ ai, passageId, description, saving, save }: TProps) => {
        const reason = disabledReason(ai, description);
        const implement = async () => {
            if (!(await save())) return;
            ai.setOpen(true);
            await ai.send(implementFromDescriptionCommand(passageId));
        };
        return (
            <Tooltip
                title={
                    reason ??
                    _(
                        'Save, then ask the AI agent to implement the description'
                    )
                }
                describeChild
            >
                <span>
                    <Button
                        size="small"
                        color="primary"
                        disabled={reason !== null || saving}
                        startIcon={<AutoAwesomeIcon fontSize="small" />}
                        data-action="implement-with-ai"
                        onClick={() => void implement()}
                    >
                        {_('Implement with AI')}
                    </Button>
                </span>
            </Tooltip>
        );
    }
);
