import {
    isCode,
    type TBodyItemDto,
    type TFunctionDto,
    type TLinkDto,
    type TMaybeCode,
    type TPassageDto,
    type TPassageType,
    type TRedirectItemDto,
    type TRedirectPassageDto,
} from '@story/protocol';
import { capitalize, deepEqual } from '@story/shared';
import { conditionOf } from './draftChoices';
import { isIllustrated } from './isIllustrated';
import { without } from './listUtils';

export type TTarget = {
    passageId: TMaybeCode<string>;
    text?: TMaybeCode<string>;
    condition?: TFunctionDto;
};

export type TTypeChange = {
    draft: TPassageDto;
    dropped: TTarget[];
};

type TPassageBase = Omit<TRedirectPassageDto, 'type' | 'body'>;

const passageBase = (from: TPassageDto): TPassageBase => ({
    passageId: from.passageId,
    chapterId: from.chapterId,
    characterId: from.characterId,
    localId: from.localId,
    version: from.version,
    file: from.file,
    params: from.params,
    docComment: from.docComment,
    split: from.split,
    isReady: from.isReady,
    ...(from.line === undefined ? {} : { line: from.line }),
    ...(from.exportName === undefined ? {} : { exportName: from.exportName }),
    ...(from.preamble === undefined ? {} : { preamble: from.preamble }),
    ...(from.execute === undefined ? {} : { execute: from.execute }),
});

export const defaultPassage = (type: TPassageType, from: TPassageDto): TPassageDto => {
    const base = passageBase(from);
    const title = capitalize(from.localId);
    switch (type) {
        case 'start':
            return { ...base, type, description: '' };
        case 'screen':
            return { ...base, type, title, image: '', body: [] };
        case 'linear':
            return { ...base, type, title, image: '', body: '' };
        case 'redirect':
            return { ...base, type, body: [] };
        case 'finish':
            // points at itself so it type-checks until the author retargets it, as a new finish passage does
            return { ...base, type, nextPassageId: from.passageId };
    }
};

const withCondition = (condition: TFunctionDto | undefined) => (condition === undefined ? {} : { condition });

const isSet = ({ passageId }: TTarget) => isCode(passageId) || passageId !== '';

// null: the targets are unknown (code) or never carried (finish), so the new type keeps its own
export const targetsOf = (draft: TPassageDto): TTarget[] | null => {
    switch (draft.type) {
        case 'screen':
            return isCode(draft.body)
                ? null
                : draft.body
                      .flatMap((item) =>
                          Array.isArray(item.links)
                              ? item.links.map((link) => ({
                                    passageId: link.passageId,
                                    text: link.text,
                                    ...withCondition(item.condition),
                                }))
                              : []
                      )
                      .filter(isSet);
        case 'redirect':
            return isCode(draft.body)
                ? null
                : draft.body
                      .map((item) => ({ passageId: item.redirect, ...withCondition(item.condition) }))
                      .filter(isSet);
        case 'linear':
        case 'start':
            return draft.nextPassageId === undefined ? [] : [{ passageId: draft.nextPassageId }].filter(isSet);
        case 'finish':
            return null;
    }
};

// a target without a condition comes from a type without conditions, so it takes an entry of any condition
const matchTargets = <T>(entries: readonly T[], targetOf: (entry: T) => TTarget, targets: readonly TTarget[]) => {
    const free = entries.map((entry) => ({ entry, target: targetOf(entry), used: false }));
    const take = (target: TTarget, sameCondition: boolean): T | undefined => {
        const found = free.find(
            (candidate) =>
                !candidate.used &&
                deepEqual(candidate.target.passageId, target.passageId) &&
                (!sameCondition || conditionOf(candidate.target) === conditionOf(target))
        );
        if (!found) return undefined;
        found.used = true;
        return found.entry;
    };
    const exact = targets.map((target) => take(target, true));
    return targets.map((target, i) => exact[i] ?? (conditionOf(target) === null ? take(target, false) : undefined));
};

const newItem = (target: TTarget, choice: TLinkDto): TBodyItemDto =>
    conditionOf(target) === null ? { links: [choice] } : { ...withCondition(target.condition), links: [choice] };

const addChoice = (body: TBodyItemDto[], target: TTarget): TBodyItemDto[] => {
    const choice: TLinkDto = { text: target.text ?? '', passageId: target.passageId };
    const condition = conditionOf(target);
    const index = body.reduce(
        (last, item, i) => (!isCode(item.links) && conditionOf(item) === condition ? i : last),
        -1
    );
    if (index === -1) return [...body, newItem(target, choice)];
    return body.map((item, i) =>
        i === index && !isCode(item.links) ? { ...item, links: [...(item.links ?? []), choice] } : item
    );
};

const withoutEmptyLinks = ({ links, ...item }: TBodyItemDto): TBodyItemDto =>
    Array.isArray(links) && links.length === 0 ? item : { ...item, ...(links === undefined ? {} : { links }) };

const isEmptyItem = (item: TBodyItemDto) => item.text === undefined && item.links === undefined;

const screenBody = (body: TMaybeCode<TBodyItemDto[]>, targets: TTarget[]): TMaybeCode<TBodyItemDto[]> => {
    if (isCode(body) && targets.length === 0) return body;
    const items = isCode(body) ? [] : body;
    const choices = items.flatMap((item, itemIndex) =>
        Array.isArray(item.links) ? item.links.map((link) => ({ itemIndex, link, condition: item.condition })) : []
    );
    const matched = matchTargets(
        choices,
        ({ link, condition }) => ({ passageId: link.passageId, ...withCondition(condition) }),
        targets
    );
    const kept = new Set(matched);
    const stripped = items.map((item, itemIndex) =>
        Array.isArray(item.links)
            ? withoutEmptyLinks({
                  ...item,
                  links: choices.filter((c) => c.itemIndex === itemIndex && kept.has(c)).map((c) => c.link),
              })
            : item
    );
    const added = targets.filter((_target, i) => matched[i] === undefined).reduce(addChoice, stripped);
    const hadLinks = items.map((item) => Array.isArray(item.links));
    return added.filter((item, i) => !isEmptyItem(item) || hadLinks[i] !== true);
};

const redirectBody = (body: TMaybeCode<TRedirectItemDto[]>, targets: TTarget[]): TMaybeCode<TRedirectItemDto[]> => {
    if (isCode(body) && targets.length === 0) return body;
    const matched = matchTargets(
        isCode(body) ? [] : body,
        (item) => ({ passageId: item.redirect, ...withCondition(item.condition) }),
        targets
    );
    return targets.map((target, i) => matched[i] ?? { ...withCondition(target.condition), redirect: target.passageId });
};

export const withTargets = (draft: TPassageDto, targets: TTarget[]): TTypeChange => {
    switch (draft.type) {
        case 'screen':
            return { draft: { ...draft, body: screenBody(draft.body, targets) }, dropped: [] };
        case 'redirect':
            return { draft: { ...draft, body: redirectBody(draft.body, targets) }, dropped: [] };
        case 'linear':
        case 'start': {
            const [first, ...rest] = targets;
            return {
                draft:
                    first === undefined
                        ? without(draft, 'nextPassageId')
                        : { ...draft, nextPassageId: first.passageId },
                dropped: rest,
            };
        }
        case 'finish':
            return { draft, dropped: targets };
    }
};

const withShared = (target: TPassageDto, source: TPassageDto): TPassageDto => {
    const next = { ...target, docComment: source.docComment, isReady: source.isReady, split: source.split };
    if (source.execute === undefined) delete next.execute;
    else next.execute = source.execute;
    if (isIllustrated(next) && isIllustrated(source)) {
        next.title = source.title;
        next.image = source.image;
    }
    return next;
};

type TChangeOptions = {
    stashed?: TPassageDto;
    pending?: TTarget[];
};

// the targets of the type being left win over the stashed ones; `pending` were dropped by an earlier change
export const changePassageType = (
    draft: TPassageDto,
    type: TPassageType,
    { stashed, pending = [] }: TChangeOptions = {}
): TTypeChange => {
    const next = withShared(stashed?.type === type ? stashed : defaultPassage(type, draft), draft);
    const own = targetsOf(draft);
    const restored = pending.filter((target) => !own?.some((t) => deepEqual(t.passageId, target.passageId)));
    const targets = own === null && restored.length === 0 ? null : [...(own ?? []), ...restored];
    return targets === null ? { draft: next, dropped: [] } : withTargets(next, targets);
};
