import { deepEqual } from '@story/shared';

export const WHOLE_DRAFT = '';

export type TMergedDraft<D> = {
    draft: D;
    conflicts: string[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const changedOnBothSides = (base: unknown, mine: unknown, theirs: unknown) =>
    !deepEqual(mine, base) && !deepEqual(theirs, base) && !deepEqual(mine, theirs);

const mergeWhole = <D>(base: D, mine: D, theirs: D): TMergedDraft<D> => ({
    draft: deepEqual(mine, base) ? theirs : mine,
    conflicts: changedOnBothSides(base, mine, theirs) ? [WHOLE_DRAFT] : [],
});

export const mergeDraft = <D>(base: D, mine: D, theirs: D): TMergedDraft<D> => {
    if (!isRecord(base) || !isRecord(mine) || !isRecord(theirs)) return mergeWhole(base, mine, theirs);
    const draft = { ...theirs };
    const conflicts: string[] = [];
    for (const key of new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])) {
        if (deepEqual(mine[key], base[key])) continue;
        if (changedOnBothSides(base[key], mine[key], theirs[key])) conflicts.push(key);
        if (mine[key] === undefined) Reflect.deleteProperty(draft, key);
        else Reflect.set(draft, key, mine[key]);
    }
    return { draft, conflicts };
};
