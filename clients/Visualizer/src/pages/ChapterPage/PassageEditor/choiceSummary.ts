import { isCode, isDeltaTime, type TLinkDto, type TMaybeCode } from '@story/protocol';
import type { TOption } from '../../../utils/option';
import { formatDelta } from '../CostField/costCode';
import type { TDiag } from './types';

export type TSummaryPart = { text: string } | { code: string };

type TChoiceSummary = {
    text: TSummaryPart[];
    details: TSummaryPart[];
};

const part = <T>(value: TMaybeCode<T>, literal: (v: T) => string): TSummaryPart =>
    isCode(value) ? { code: value.code } : { text: literal(value) };

const wrapped = (open: string, inner: TSummaryPart, close: string): TSummaryPart[] => [
    { text: open },
    inner,
    { text: close },
];

const costGroups = (cost: TLinkDto['cost'], name: (id: string) => string): TSummaryPart[][] => {
    if (cost === undefined) return [];
    if (isCode(cost)) return [wrapped('(', { code: cost.code }, ')')];
    const groups: TSummaryPart[][] = [];
    const time = isDeltaTime(cost) ? cost : cost.time;
    if (time !== undefined && (isCode(time) || time.seconds > 0)) {
        groups.push(
            wrapped(
                '(',
                part(time, (t) => formatDelta(t.seconds)),
                ')'
            )
        );
    }
    if (isDeltaTime(cost)) return groups;
    if (cost.items !== undefined && (isCode(cost.items) || cost.items.length > 0)) {
        groups.push(
            wrapped(
                '(',
                part(cost.items, (list) => list.map((i) => `${i.amount} ${name(i.id)}`).join(', ')),
                ')'
            )
        );
    }
    if (cost.tools !== undefined && (isCode(cost.tools) || cost.tools.length > 0)) {
        groups.push(
            wrapped(
                '[',
                part(cost.tools, (list) => list.map(name).join(', ')),
                ']'
            )
        );
    }
    return groups;
};

export const choiceSummary = (choice: TLinkDto, items: TOption[]): TChoiceSummary => {
    const name = (id: string) => items.find((i) => i.id === id)?.label || id;
    const text = isCode(choice.text) ? [{ code: choice.text.code }] : choice.text === '' ? [] : [{ text: choice.text }];
    const target = isCode(choice.passageId) ? [[{ code: choice.passageId.code }]] : [];
    const details = [...target, ...costGroups(choice.cost, name)].flatMap((group, i) =>
        i === 0 ? group : [{ text: ' ' }, ...group]
    );
    return { text, details };
};

const CHOICE_FIELDS = [
    '',
    '.text',
    '.passageId',
    '.autoPriortiy',
    '.cost',
    '.cost.time',
    '.cost.items',
    '.cost.tools',
    '.onFinish',
];

export const choiceHasDiagnostics = (diag: TDiag, path: string) =>
    CHOICE_FIELDS.some((f) => diag(`${path}${f}`).length > 0);
