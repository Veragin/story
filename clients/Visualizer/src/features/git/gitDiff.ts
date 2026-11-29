export type TDiffLineKind = 'meta' | 'hunk' | 'added' | 'removed' | 'context';

export type TDiffLine = { kind: TDiffLineKind; text: string };

const HUNK_LINE_KINDS: Readonly<Record<string, TDiffLineKind>> = {
    '+': 'added',
    '-': 'removed',
    ' ': 'context',
};

// inside a hunk `--- x` is a removed line, not a file header
export const parseDiff = (diff: string): TDiffLine[] => {
    if (diff === '') return [];
    const lines = (diff.endsWith('\n') ? diff.slice(0, -1) : diff).split('\n');
    let inHunk = false;
    return lines.map((text) => {
        if (text.startsWith('@@')) {
            inHunk = true;
            return { kind: 'hunk', text };
        }
        const hunkKind = inHunk ? HUNK_LINE_KINDS[text.charAt(0)] : undefined;
        if (hunkKind) return { kind: hunkKind, text };
        if (!text.startsWith('\\')) inHunk = false;
        return { kind: 'meta', text };
    });
};
