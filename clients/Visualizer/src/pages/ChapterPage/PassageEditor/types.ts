import type { TCreatePassageBody, TDiagnosticDto, TPassageDto, TPassageEdgeDto } from '@story/protocol';
import type { AiModule } from '../../../modules/AiModule/AiModule';
import type { TOption } from '../../../utils/option';

export type TDiag = (path: string) => TDiagnosticDto[];

type TEditFn = (mutate: (draft: TPassageDto) => void) => void;

export type TNewPassageFields = Pick<TCreatePassageBody, 'title'>;

export type TPassageCreator = {
    idPrefix: string;
    characterPassages: TOption[];
    create: (localId: string, fields?: TNewPassageFields) => Promise<boolean>;
};

export type TOpenPassage = (passageId: string) => void;

export type TPassageAi = Pick<AiModule, 'available' | 'enabled' | 'locked' | 'send' | 'setOpen'>;

export type TPassageParent = {
    id: string;
    label: string;
    kind: TPassageEdgeDto['kind'];
};

export type TOptionsProps = {
    passageOptions: TOption[];
    itemOptions: TOption[];
    passageCreator?: TPassageCreator;
    onOpenPassage: TOpenPassage;
};

export type TFieldsProps<D extends TPassageDto = TPassageDto> = TOptionsProps & {
    draft: D;
    finishOptions: TOption[];
    edit: TEditFn;
    diag: TDiag;
    preamble?: string;
};

export type TListProps<T> = TOptionsProps & {
    items: T[];
    onChange: (items: T[]) => void;
    diag: TDiag;
};
