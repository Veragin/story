import type { ComponentProps } from 'react';
import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import { TitleWithChip } from './TitleWithChip';

type TWithoutChip<P> = P extends unknown ? Omit<P, 'variant' | 'chip'> : never;

type TProps = TWithoutChip<ComponentProps<typeof TitleWithChip>> & {
    badge?: string;
};

export const SidebarHeading = ({ badge, ...title }: TProps) => (
    <SRow>
        <TitleWithChip {...title} variant="sidebar" chip={badge} />
    </SRow>
);

const SRow = styled('div')`
    display: flex;
    align-items: center;
    gap: ${spacingCss(1)};
`;
