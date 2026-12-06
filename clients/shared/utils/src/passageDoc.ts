/** The first line of a passage's JSDoc that marks it for splitting into several passages; not part of the description. */
export const SPLIT_MARK = '@split';

export type TPassageDoc = {
    split: boolean;
    description: string;
};

/** Splits a passage's JSDoc text into the `@split` flag (its first line) and the author's description. */
export const parsePassageDoc = (text: string): TPassageDoc => {
    const [first, ...rest] = text.split(/\r?\n/);
    if (first.trim() !== SPLIT_MARK) return { split: false, description: text };
    const start = rest.findIndex((line) => line.trim() !== '');
    return { split: true, description: start === -1 ? '' : rest.slice(start).join('\n') };
};

/** The JSDoc text for a passage: `@split` first when set, then the description; `''` means no comment. */
export const formatPassageDoc = ({ split, description }: TPassageDoc): string => {
    if (!split) return description;
    return description === '' ? SPLIT_MARK : `${SPLIT_MARK}\n${description}`;
};
