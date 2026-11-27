export type THashHsl = {
    saturation: number;
    lightness: number;
    hue?: 'int32' | 'mod360';
};

export type THashColorScheme = readonly string[] | THashHsl;

const HUES = 360;

const hashOf = (key: string, modulus: 'int32' | 'mod360'): number => {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        const next = hash * 31 + key.charCodeAt(i);
        hash = modulus === 'int32' ? next | 0 : next % HUES;
    }
    return hash;
};

const isPalette = (scheme: THashColorScheme): scheme is readonly string[] => Array.isArray(scheme);

export const hashColor = (key: string, scheme: THashColorScheme): string => {
    if (isPalette(scheme)) return scheme[(hashOf(key, 'int32') >>> 0) % scheme.length];
    const hue = Math.abs(hashOf(key, scheme.hue ?? 'int32')) % HUES;
    return `hsl(${hue}, ${scheme.saturation}%, ${scheme.lightness}%)`;
};
