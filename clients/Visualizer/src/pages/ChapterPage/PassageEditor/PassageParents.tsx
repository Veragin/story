import { Chip, styled, Tooltip } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import TouchAppIcon from '@mui/icons-material/TouchApp';
import { spacingCss } from '@story/ui';
import { HintText } from '../../../components/feedback/HintText';
import type { TOpenPassage, TPassageParent } from './types';

type TProps = {
    parents: TPassageParent[];
    isStart: boolean;
    onOpenPassage: TOpenPassage;
};

const KIND_ICONS: Record<TPassageParent['kind'], SvgIconComponent> = {
    link: TouchAppIcon,
    redirect: AltRouteIcon,
    next: ArrowForwardIcon,
};

const KIND_LABELS: Record<
    TPassageParent['kind'],
    (passageId: string) => string
> = {
    link: (passageId) => _('Choice from %s', passageId),
    redirect: (passageId) => _('Redirect from %s', passageId),
    next: (passageId) => _('Next passage of %s', passageId),
};

export const PassageParents = ({ parents, isStart, onOpenPassage }: TProps) => {
    if (parents.length === 0 && isStart) return null;
    return (
        <SRow aria-label={_('Reached from')} data-passage-parents>
            <HintText>{_('Reached from')}</HintText>
            {parents.length === 0 ? (
                <HintText>{_('No passage leads here')}</HintText>
            ) : (
                parents.map(({ id, label, kind }) => {
                    const KindIcon = KIND_ICONS[kind];
                    return (
                        <Tooltip key={id} title={KIND_LABELS[kind](id)}>
                            <Chip
                                size="small"
                                variant="outlined"
                                icon={<KindIcon />}
                                label={label}
                                data-parent={id}
                                data-kind={kind}
                                onClick={() => onOpenPassage(id)}
                            />
                        </Tooltip>
                    );
                })
            )}
        </SRow>
    );
};

const SRow = styled('div')`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${spacingCss(0.5)};
`;
