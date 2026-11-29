import type { TPoint } from '../../../canvas';
import type { TGraphShapeData } from './nodeStyles';

export type TGraphTooltip = { text: string; x: number; y: number } | null;

const tooltipText = (data: TGraphShapeData | undefined): string | null => {
    if (data?.kind === 'passage') return `${data.node.id} · ${_('click to edit')}`;
    if (data?.kind !== 'ghost') return null;
    return data.ghost.resolved
        ? _('%s (another chapter) · double-click to open', data.ghost.passageId)
        : _('%s does not exist', data.ghost.passageId || '?');
};

export const hoverTooltip = (data: TGraphShapeData | undefined, screen: TPoint): TGraphTooltip => {
    const text = tooltipText(data);
    return text ? { text, x: screen.x + 14, y: screen.y + 14 } : null;
};
