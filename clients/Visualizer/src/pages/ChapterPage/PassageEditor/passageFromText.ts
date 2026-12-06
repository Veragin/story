import { isCode, type TMaybeCode } from '@story/protocol';
import { validateId } from '@story/shared';
import { idProblemMessage } from '../../../components/dialog/idMessages';
import { idFromTitle } from '../../../utils/idFromTitle';
import type { TPassageCreator } from './types';

const ID_FALLBACK = 'passage';

type TIsTaken = (localId: string) => boolean;

export const isTakenBy =
    ({ idPrefix, characterPassages }: TPassageCreator): TIsTaken =>
    (localId) =>
        characterPassages.some((p) => p.id === idPrefix + localId);

export const localIdFromText = (text: string, isTaken: TIsTaken): string | null => {
    const title = text.trim();
    return title === '' ? null : idFromTitle(title, ID_FALLBACK, isTaken);
};

export const localIdError = (localId: string, isTaken: TIsTaken): string | null => {
    const problem = validateId(localId) ?? (isTaken(localId) ? 'taken' : null);
    return problem === null ? null : idProblemMessage(problem);
};

const typedLocalId = (input: string, idPrefix: string): string | null => {
    const local = input.startsWith(idPrefix) ? input.slice(idPrefix.length) : input;
    if (local === '') return null;
    return validateId(local) === null ? local : idFromTitle(local, ID_FALLBACK);
};

export const createTargetOption = (creator: TPassageCreator | undefined, choiceText: TMaybeCode<string>) => {
    if (!creator) return {};
    const { idPrefix, create } = creator;
    const title = isCode(choiceText) ? '' : choiceText.trim();
    const fromText = localIdFromText(title, isTakenBy(creator));
    const isFromText = (id: string) => fromText !== null && id === idPrefix + fromText;
    return {
        createFirst: true,
        createWhenEmpty: true,
        createIdOf: (input: string) => {
            const local = input === '' ? fromText : typedLocalId(input, idPrefix);
            return local === null ? null : idPrefix + local;
        },
        createLabel: (id: string) => (isFromText(id) ? _('+ %s from the choice text', id) : _('+ %s', id)),
        onCreateOption: (id: string) => create(id.slice(idPrefix.length), isFromText(id) ? { title } : {}),
    };
};
