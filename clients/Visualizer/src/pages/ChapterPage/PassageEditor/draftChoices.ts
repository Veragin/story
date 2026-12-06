import { isCode, type TBodyItemDto, type TFunctionDto, type TLinkDto } from '@story/protocol';
import { replaceAt } from './listUtils';

export type TDraftChoice = {
    itemIndex: number;
    linkIndex: number;
    choice: TLinkDto;
    condition: string | null;
};

type TChoiceAt = Pick<TDraftChoice, 'itemIndex' | 'linkIndex'>;

export const EMPTY_CHOICE: TLinkDto = { text: '', passageId: '' };

// a literal `true` reads as `{ code: 'true' }`
export const conditionOf = (item: { condition?: TFunctionDto }): string | null => {
    const code = item.condition?.code.trim();
    return code === undefined || code === '' || code === 'true' ? null : code;
};

export const draftChoicesOf = (body: readonly TBodyItemDto[]): TDraftChoice[] =>
    body.flatMap((item, itemIndex) =>
        Array.isArray(item.links)
            ? item.links.map((choice, linkIndex) => ({ itemIndex, linkIndex, choice, condition: conditionOf(item) }))
            : []
    );

export const hasCodeChoices = (body: readonly TBodyItemDto[]): boolean => body.some((item) => isCode(item.links));

const mapChoices = (
    body: TBodyItemDto[],
    itemIndex: number,
    change: (choices: TLinkDto[]) => TLinkDto[]
): TBodyItemDto[] => {
    const item = body[itemIndex];
    if (!item || isCode(item.links)) return body;
    return replaceAt(body, itemIndex, { ...item, links: change(item.links ?? []) });
};

export const updateChoice = (body: TBodyItemDto[], { itemIndex, linkIndex }: TChoiceAt, choice: TLinkDto) =>
    mapChoices(body, itemIndex, (choices) => replaceAt(choices, linkIndex, choice));

export const removeChoice = (body: TBodyItemDto[], { itemIndex, linkIndex }: TChoiceAt) =>
    mapChoices(body, itemIndex, (choices) => choices.filter((_choice, i) => i !== linkIndex));

const lastOpenItemIndex = (body: readonly TBodyItemDto[]): number =>
    body.reduce((last, item, i) => (conditionOf(item) === null && !isCode(item.links) ? i : last), -1);

export const addChoice = (body: TBodyItemDto[], choice: TLinkDto = EMPTY_CHOICE): TBodyItemDto[] => {
    const target = lastOpenItemIndex(body);
    return target === -1 ? [...body, { links: [choice] }] : mapChoices(body, target, (choices) => [...choices, choice]);
};
