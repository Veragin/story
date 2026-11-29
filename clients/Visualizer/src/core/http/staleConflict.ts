import { ApiError } from './ApiError';

type TStaleError<T> = ApiError & { readonly current: T | null };

export const isStaleError = <T = unknown>(
    e: unknown,
    isCurrent?: (value: unknown) => value is T
): e is TStaleError<T> =>
    e instanceof ApiError && e.isStale && (e.current === null || !isCurrent || isCurrent(e.current));
