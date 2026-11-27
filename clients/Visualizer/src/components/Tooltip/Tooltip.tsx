import type { ReactNode } from 'react';
import { styled } from '@mui/material';

type TTooltipVariant = 'panel' | 'compact';

type TProps = {
    x: number;
    y: number;
    variant?: TTooltipVariant;
    children: ReactNode;
};

export const Tooltip = ({ x, y, variant = 'panel', children }: TProps) => (
    <STooltip $variant={variant} style={{ left: x, top: y }}>
        {children}
    </STooltip>
);

const STooltip = styled('div', {
    shouldForwardProp: (prop) => prop !== '$variant',
})<{ $variant: TTooltipVariant }>(({ theme, $variant }) => ({
    position: 'absolute',
    pointerEvents: 'none',
    maxWidth: 320,
    ...($variant === 'panel'
        ? {
              padding: '6px 10px',
              borderRadius: 6,
              background: theme.palette.surface.overlay,
              color: theme.palette.text.primary,
              fontSize: theme.typography.small.fontSize,
              whiteSpace: 'pre-wrap',
              zIndex: 2,
          }
        : {
              padding: '4px 8px',
              borderRadius: 4,
              background: '#333e',
              color: '#eee',
              fontSize: theme.typography.meta.fontSize,
          }),
}));
