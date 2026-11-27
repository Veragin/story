import type { TVersion } from '@story/protocol';
import { getUiState, removeUiState, setUiState } from '../uiState';

export type TStoredDraft<D> = {
    baseVersion: TVersion;
    // the base as a draft, so a restore can tell my changes from the server's
    base: D;
    draft: D;
};

export const DRAFT_WRITE_DELAY_MS = 300;

const storageKey = (persistKey: string) => `draft:${persistKey}`;

const isStoredDraft = (value: unknown): value is TStoredDraft<unknown> =>
    typeof value === 'object' &&
    value !== null &&
    'baseVersion' in value &&
    typeof value.baseVersion === 'string' &&
    'base' in value &&
    'draft' in value;

export const readDraft = <D>(persistKey: string): TStoredDraft<D> | null => {
    const stored = getUiState<TStoredDraft<D> | null>(storageKey(persistKey), null);
    return isStoredDraft(stored) ? stored : null;
};

export const writeDraft = <D>(persistKey: string, stored: TStoredDraft<D>) => {
    setUiState(storageKey(persistKey), stored);
};

export const clearDraft = (persistKey: string) => {
    removeUiState(storageKey(persistKey));
};

type TPendingWrite = { persistKey: string; stored: TStoredDraft<unknown> };

// the first change is written at once, later ones at most every `delayMs`
export class DraftWriter {
    private pending: TPendingWrite | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;

    constructor(private readonly delayMs = DRAFT_WRITE_DELAY_MS) {}

    write<D>(persistKey: string, stored: TStoredDraft<D>) {
        if (this.pending && this.pending.persistKey !== persistKey) this.flush();
        this.pending = { persistKey, stored };
        if (this.timer === null) this.flush();
    }

    clear(persistKey: string) {
        if (this.pending?.persistKey === persistKey) this.pending = null;
        clearDraft(persistKey);
    }

    flush() {
        const pending = this.pending;
        this.pending = null;
        if (pending) {
            writeDraft(pending.persistKey, pending.stored);
            this.timer ??= setTimeout(this.tick, this.delayMs);
        }
    }

    private tick = () => {
        this.timer = null;
        this.flush();
    };
}
