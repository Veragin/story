import type { TEntityDtoByKind, TEntityKind } from '@story/protocol';
import { isEntityDto } from '../domain/dtoGuards';

export const defined = <T>(value: T | null | undefined, what = 'a value'): T => {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, got ${String(value)}`);
    return value;
};

export const instanceOf = <T>(value: unknown, type: abstract new (...args: never[]) => T): T => {
    if (value instanceof type) return value;
    throw new Error(`Expected a ${type.name}, got ${String(value)}`);
};

const isEntityOfKind = <K extends TEntityKind>(value: unknown, kind: K): value is TEntityDtoByKind[K] =>
    isEntityDto(value) && value.kind === kind;

export const entityOfKind = <K extends TEntityKind>(kind: K, value: unknown): TEntityDtoByKind[K] => {
    if (!isEntityOfKind(value, kind)) throw new Error(`Expected one of the ${kind}, got ${JSON.stringify(value)}`);
    return value;
};
