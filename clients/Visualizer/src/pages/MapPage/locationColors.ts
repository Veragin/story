import type { TLocationShapeDto } from '@story/protocol';
import { hashColor } from '../../utils/hashColor';

const LOCATION_FILL_ALPHA = '73';

const LOCATION_COLORS = ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4db6ac', '#f06292', '#aed581'];

export const defaultLocationColor = (id: string) => hashColor(id, LOCATION_COLORS);

export const locationColor = (id: string, shape: TLocationShapeDto | undefined): string => {
    for (const candidate of [shape?.stroke, shape?.fill]) {
        if (!candidate) continue;
        if (/^#[0-9a-fA-F]{6}/.test(candidate)) return candidate.slice(0, 7).toLowerCase();
        const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(candidate);
        if (rgb)
            return `#${rgb
                .slice(1, 4)
                .map((c) => Math.min(255, +c).toString(16).padStart(2, '0'))
                .join('')}`;
    }
    return defaultLocationColor(id);
};

export const locationStyle = (color: string): Pick<TLocationShapeDto, 'fill' | 'stroke'> => ({
    fill: `${color.slice(0, 7)}${LOCATION_FILL_ALPHA}`,
    stroke: color.slice(0, 7),
});
