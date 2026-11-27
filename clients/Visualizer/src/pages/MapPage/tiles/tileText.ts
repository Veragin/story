import { wrapText } from '../../../canvas';
import { DESCRIPTION_FONT_SIZE, DESCRIPTION_MAX_LINES, MAP_TILE_WIDTH } from './tileConstants';

export const TILE_FONT_FAMILY = 'system-ui, sans-serif';
const TEXT_MAX_WIDTH = MAP_TILE_WIDTH * 0.86;

export const textColorFor = (background: string | undefined): string => {
    const hex = background?.replace('#', '') ?? '';
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex.slice(0, 6);
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#ffffff';
    const [r, g, b] = [0, 2, 4].map((k) => parseInt(full.slice(k, k + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff';
};

export const descriptionLines = (description: string): string[] => {
    const font = { fontSize: DESCRIPTION_FONT_SIZE, fontFamily: TILE_FONT_FAMILY };
    const lines = wrapText(description, TEXT_MAX_WIDTH, font);
    if (lines.length <= DESCRIPTION_MAX_LINES) return lines;
    const kept = lines.slice(0, DESCRIPTION_MAX_LINES);
    kept[kept.length - 1] = `${kept[kept.length - 1].replace(/\s*\S{0,3}$/, '')}…`;
    return kept;
};

export const ellipsize = (text: string, fontSize: number, fontWeight?: string): string => {
    const lines = wrapText(text, TEXT_MAX_WIDTH, { fontSize, fontFamily: TILE_FONT_FAMILY, fontWeight });
    return lines.length > 1 ? `${lines[0]}…` : text;
};
