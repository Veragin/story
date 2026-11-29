import type { TDiagnosticDto, TReferenceDto } from '@story/protocol';

export type TWriteFailure =
    | { status: 'invalid'; diagnostics: TDiagnosticDto[] }
    | { status: 'referenced'; references: TReferenceDto[] }
    | { status: 'stale'; current: unknown }
    | { status: 'exists'; message: string }
    | { status: 'error'; message: string };

export type TWriteResult<T> = { status: 'ok'; value: T } | TWriteFailure;

export const formatDiagnostic = (d: TDiagnosticDto) =>
    `${d.file}:${d.line}:${d.column} ${d.code ? `TS${d.code}: ` : ''}${d.message}`;

export const failureText = (failure: TWriteFailure): string => {
    switch (failure.status) {
        case 'invalid':
            return failure.diagnostics.map(formatDiagnostic).join('\n');
        case 'error':
        case 'exists':
            return failure.message;
        default:
            return _('Not saved (%s).', failure.status);
    }
};

export const failureMessage = (failure: TWriteFailure, what: string): string => {
    switch (failure.status) {
        case 'invalid':
            return `${what}: ${failure.diagnostics.map((d) => d.message).join('; ')}`;
        case 'error':
        case 'exists':
            return `${what}: ${failure.message}`;
        default:
            return `${what} (${failure.status}).`;
    }
};
