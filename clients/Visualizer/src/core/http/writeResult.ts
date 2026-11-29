import type { TWriteFailure, TWriteResult } from '../../utils/writeFailure';
import { ApiError } from './ApiError';
import { errorMessage } from './errorMessage';

export const failureOf = (e: unknown): TWriteFailure => {
    if (!(e instanceof ApiError)) return { status: 'error', message: errorMessage(e) };
    if (e.isInvalid) return { status: 'invalid', diagnostics: e.diagnostics };
    if (e.isReferenced) return { status: 'referenced', references: e.references };
    if (e.isStale) return { status: 'stale', current: e.current };
    if (e.code === 'exists') return { status: 'exists', message: errorMessage(e) };
    return { status: 'error', message: errorMessage(e) };
};

export const writeResult = async <T>(call: () => Promise<T>): Promise<TWriteResult<T>> => {
    try {
        return { status: 'ok', value: await call() };
    } catch (e) {
        return failureOf(e);
    }
};
