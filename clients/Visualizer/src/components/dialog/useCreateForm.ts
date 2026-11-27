import { useState } from 'react';
import { validateId } from '@story/shared';
import { failureText, type TWriteFailure, type TWriteResult } from '../../core/http/writeResult';
import { useDialogSubmit } from './useDialogSubmit';
import { idProblemMessage, type TIdFieldProblem } from './idMessages';

type TIdOptions = {
    value: string;
    isTaken?: (id: string) => boolean;
    optional?: boolean;
};

type TOptions<T> = {
    id?: TIdOptions;
    invalid?: boolean;
    submit: () => Promise<TWriteResult<T>>;
    onCreated: (value: T) => void;
    describeFailure?: (failure: TWriteFailure) => string;
};

export type TCreateForm = {
    busy: boolean;
    error: string | null;
    touched: boolean;
    disabled: boolean;
    idError: string | null;
    submit: () => Promise<void>;
};

const idProblemOf = (
    { value, isTaken, optional = false }: TIdOptions,
    takenOnServer: readonly string[]
): TIdFieldProblem | null => {
    if (optional && value === '') return null;
    const problem = validateId(value);
    if (problem) return problem;
    return isTaken?.(value) || takenOnServer.includes(value) ? 'taken' : null;
};

export const useCreateForm = <T>({
    id,
    invalid = false,
    submit,
    onCreated,
    describeFailure = failureText,
}: TOptions<T>): TCreateForm => {
    const [takenOnServer, setTakenOnServer] = useState<readonly string[]>([]);
    const idProblem = id ? idProblemOf(id, takenOnServer) : null;
    const canSubmit = idProblem === null && !invalid;

    const dialog = useDialogSubmit(
        async () => {
            const result = await submit();
            if (result.status === 'ok') onCreated(result.value);
            else if (result.status === 'exists' && id) setTakenOnServer((taken) => [...taken, id.value]);
            else dialog.setError(describeFailure(result));
        },
        { canSubmit }
    );

    const showIdError = idProblem !== null && (dialog.touched || id?.value !== '');
    return {
        busy: dialog.busy,
        error: dialog.error,
        touched: dialog.touched,
        disabled: dialog.touched && !canSubmit,
        idError: showIdError ? idProblemMessage(idProblem) : null,
        submit: dialog.submit,
    };
};
