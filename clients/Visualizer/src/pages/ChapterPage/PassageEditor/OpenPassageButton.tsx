import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import type { TOpenPassage } from './types';

type TProps = {
    target: string | undefined;
    onOpenPassage: TOpenPassage;
};

export const OpenPassageButton = ({ target, onOpenPassage }: TProps) => (
    <TooltipIconButton
        title={
            target === undefined
                ? _('No passage to open')
                : _('Open passage %s', target)
        }
        icon={OpenInNewIcon}
        data-action="open-target"
        disabled={target === undefined}
        onClick={target === undefined ? undefined : () => onOpenPassage(target)}
    />
);
