import type { TPassageType } from '@story/shared';
import type { TDeltaTimeDto, TFunctionDto, TMaybeCode, TSourceRef, TVersioned, TVersionedBody } from './common';

export type { TPassageType };

type TPassageBaseDto = TVersioned &
    TSourceRef & {
        /** `<chapterId>-<characterId>-<localId>`. */
        passageId: string;
        chapterId: string;
        characterId: string;
        localId: string;
        /** Parameters the passage function declares, e.g. `['s', 'e']`. */
        params: string[];
        /** Statements before the `return` of a block-bodied passage function, verbatim; read-only. */
        preamble?: string;
        /** The JSDoc on the passage function: an author's note of what it should do (`''` for none), without the `@split` line. */
        docComment: string;
        /** The author asks for the description to be implemented as several passages: the JSDoc's first line is `@split`. */
        split: boolean;
        /** The author marked the passage finished; `false` when the source omits it. */
        isReady: boolean;
        execute?: TFunctionDto;
    };

export type TScreenPassageDto = TPassageBaseDto & {
    type: 'screen';
    title: TMaybeCode<string>;
    /** A text description of the art (`''` for none); the picture is the sibling `.webp` or `.png`, or `@<path>` links another image, relative to `file`. */
    image: TMaybeCode<string>;
    body: TMaybeCode<TBodyItemDto[]>;
};

type TNextPassageDto = {
    nextPassageId?: TMaybeCode<string>;
};

export type TLinearPassageDto = TPassageBaseDto &
    TNextPassageDto & {
        type: 'linear';
        title: TMaybeCode<string>;
        /** A text description of the art (`''` for none); the picture is the sibling `.webp` or `.png`, or `@<path>` links another image, relative to `file`. */
        image: TMaybeCode<string>;
        body: TMaybeCode<string>;
    };

/** The chapter's entry point. */
export type TStartPassageDto = TPassageBaseDto &
    TNextPassageDto & {
        type: 'start';
        description: TMaybeCode<string>;
    };

export type TRedirectPassageDto = TPassageBaseDto & {
    type: 'redirect';
    body: TMaybeCode<TRedirectItemDto[]>;
};

export type TFinishPassageDto = TPassageBaseDto & {
    type: 'finish';
    /** A full passage id in another chapter, for the same character. */
    nextPassageId: TMaybeCode<string>;
};

export type TPassageDto =
    | TStartPassageDto
    | TScreenPassageDto
    | TLinearPassageDto
    | TRedirectPassageDto
    | TFinishPassageDto;

/** Passages with an optional next passage and no links. */
export type TSequentialPassageDto = TStartPassageDto | TLinearPassageDto;

/** Passages shown with a title and an image. */
export type TIllustratedPassageDto = TScreenPassageDto | TLinearPassageDto;

export type TBodyItemDto = {
    /** An expression, not a function; a literal `true` reads as `{ code: 'true' }`. */
    condition?: TFunctionDto;
    text?: TMaybeCode<string>;
    links?: TMaybeCode<TLinkDto[]>;
};

export type TRedirectItemDto = {
    /** An expression, not a function; the first item whose condition holds wins. */
    condition?: TFunctionDto;
    /** Full passage id. */
    redirect: TMaybeCode<string>;
};

export type TLinkDto = {
    text: TMaybeCode<string>;
    /** Full passage id. */
    passageId: TMaybeCode<string>;
    /** Spelled as in `types/TPassage.ts` (sic). */
    autoPriortiy?: TMaybeCode<number>;
    cost?: TMaybeCode<TLinkCostDto>;
    onFinish?: TFunctionDto;
};

/** Tell the variants apart with `isDeltaTime`. */
export type TLinkCostDto = TDeltaTimeDto | TLinkCostObjectDto;

export type TLinkCostObjectDto = {
    time?: TMaybeCode<TDeltaTimeDto>;
    items?: TMaybeCode<{ id: string; amount: number }[]>;
    /** Item ids. */
    tools?: TMaybeCode<string[]>;
};

/** Every string literal in a `passageId`, `redirect` or `nextPassageId` position, code fields included. */
export type TPassageEdgeDto = {
    from: string;
    to: string;
    kind: 'link' | 'redirect' | 'next';
    /** Found inside a code expression rather than a plain literal. */
    conditional: boolean;
    /** `to` exists; dangling links are still reported. */
    resolved: boolean;
};

export type TChapterPassagesDto = {
    chapterId: string;
    passages: TPassageDto[];
    edges: TPassageEdgeDto[];
};

/** A changed `type` rewrites the passage: send every field the new type requires. */
export type TPassageEditable =
    | Partial<Pick<TScreenPassageDto, 'type' | 'execute' | 'title' | 'image' | 'body'>>
    | Partial<Pick<TStartPassageDto, 'type' | 'execute' | 'description' | 'nextPassageId'>>
    | Partial<Pick<TLinearPassageDto, 'type' | 'execute' | 'title' | 'image' | 'body' | 'nextPassageId'>>
    | Partial<Pick<TRedirectPassageDto, 'type' | 'execute' | 'body'>>
    | Partial<Pick<TFinishPassageDto, 'type' | 'execute' | 'nextPassageId'>>;

export type TCreatePassageBody = {
    characterId: string;
    localId: string;
    type: TPassageType;
    title?: string;
};

/** Omitted fields are left untouched. */
export type TUpdatePassageBody = TVersionedBody &
    TPassageEditable & {
        docComment?: string;
        isReady?: boolean;
        split?: boolean;
    };

export type TDeletePassageBody = TVersionedBody;
