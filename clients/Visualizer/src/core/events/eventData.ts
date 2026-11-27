import { isOneOf, isRecord } from '@story/shared';

export const eventData = (e: Event): unknown => {
    if (!('data' in e) || typeof e.data !== 'string') return undefined;
    try {
        return JSON.parse(e.data);
    } catch {
        return undefined;
    }
};

export const isEventOfType = <T extends string>(
    value: unknown,
    types: readonly T[]
): value is Record<string, unknown> & { type: T } => isRecord(value) && isOneOf(value.type, types);
