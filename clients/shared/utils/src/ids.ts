/** `<chapter>-<character>-<passage>`, with neither part narrowed. */
export type TPassageId = `${string}-${string}-${string}`;

export type TPassageIdFor<E extends string, Ch extends string> = `${E}-${Ch}-${string}`;

/** The server's rule for entity, catalog entry, chapter, trigger, character and passage ids. */
export const ID_RE = /^[a-z][A-Za-z0-9_]*$/;

/** Catalog names: like {@link ID_RE}, without `_`. */
export const CATALOG_NAME_RE = /^[a-z][A-Za-z0-9]*$/;

export type TIdProblem = 'required' | 'dash' | 'format';

/** `dash` is reported apart from `format` because `-` separates the parts of a passage id. */
export const validateId = (id: string, pattern: RegExp = ID_RE): TIdProblem | null => {
    if (id === '') return 'required';
    if (id.includes('-')) return 'dash';
    return pattern.test(id) ? null : 'format';
};
