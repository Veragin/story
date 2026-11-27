import type { TApiErrorBody, TDiagnosticDto } from '@story/protocol';
import { ApiError } from '../http/ApiError';

export const fail = (status: number, body: TApiErrorBody): never => {
    throw new ApiError(status, body);
};

export const notFound = (what: string) => fail(404, { error: 'not_found', message: `No ${what}` });

export const invalid = (diagnostics: TDiagnosticDto[]) => fail(422, { error: 'invalid', diagnostics });

export const clone = <T>(value: T): T => structuredClone(value);

export const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

export type TSeed<T> = T extends unknown ? Omit<T, 'version'> : never;
