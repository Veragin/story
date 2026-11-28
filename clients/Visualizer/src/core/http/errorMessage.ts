import type { TApiErrorBody } from '@story/protocol';
import { formatDiagnostic } from '../../utils/writeFailure';
import { ApiError } from './ApiError';

export const errorBodyMessage = (body: TApiErrorBody, status?: number): string => {
    if (body.message) return `${body.error}: ${body.message}`;
    return status === undefined ? body.error : `${body.error} (${status})`;
};

export const errorMessage = (e: unknown): string => {
    if (e instanceof ApiError) {
        if (e.isNotImplemented) return _('The server does not implement this yet (501).');
        if (e.isInvalid && e.diagnostics.length > 0) return e.diagnostics.map(formatDiagnostic).join('\n');
        return errorBodyMessage(e.body, e.status);
    }
    return e instanceof Error ? e.message : String(e);
};
