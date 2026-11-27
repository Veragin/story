import type { TChangeEvent, TResourceKind } from '@story/protocol';

export type TEventFilter = {
    kind: TResourceKind | '*';
    id?: string;
    chapterId?: string;
};

export type TEventListener = (event: TChangeEvent) => void;

export const matchesFilter = (filter: TEventFilter, event: TChangeEvent): boolean => {
    if (filter.kind !== '*' && filter.kind !== event.kind) return false;
    if (filter.chapterId !== undefined && event.chapterId !== undefined && filter.chapterId !== event.chapterId) {
        return false;
    }
    if (filter.id === undefined || filter.id === event.id || event.id === '*') return true;
    if (event.id.endsWith('/*')) return filter.id.startsWith(event.id.slice(0, -1));
    return false;
};
