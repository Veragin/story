import { useState } from 'react';

export type TExpandedRows<K> = {
    isOpen: (key: K) => boolean;
    expand: (key: K) => void;
    toggle: (key: K) => void;
    remap: (move: (key: K) => K | undefined) => void;
};

export const useExpandedRows = <K>(): TExpandedRows<K> => {
    const [open, setOpen] = useState<ReadonlySet<K>>(() => new Set());
    return {
        isOpen: (key) => open.has(key),
        expand: (key) => setOpen((o) => new Set(o).add(key)),
        toggle: (key) =>
            setOpen((o) => {
                const next = new Set(o);
                if (!next.delete(key)) next.add(key);
                return next;
            }),
        remap: (move) =>
            setOpen(
                (o) =>
                    new Set(
                        [...o].flatMap((key) => {
                            const moved = move(key);
                            return moved === undefined ? [] : [moved];
                        })
                    )
            ),
    };
};

// rows keyed by index: the ones after the removed row move up by one
export const indexAfterRemoving =
    (removed: number) =>
    (index: number): number | undefined =>
        index === removed ? undefined : index > removed ? index - 1 : index;
