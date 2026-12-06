import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { TClearedReferenceDto, TDiagnosticDto, TOkDto, TReferenceDto, TVersion } from '@story/protocol';
import type { TWriteFailure, TWriteResult } from '../../utils/writeFailure';
import { Latest } from '../Latest';
import { DraftWriter, readDraft, type TStoredDraft } from './draftStorage';
import { mergeDraft } from './mergeDraft';

export type TStale<T> = { current: T | null };

export type TResourceStatus = 'idle' | 'loading' | 'ready' | 'error';

type TVersionedBase = { version: TVersion };

export type TDraftResourceOptions<T extends TVersionedBase, D> = {
    toDraft: (base: T) => D;
    sameDraft: (a: D, b: D) => boolean;
    parseCurrent: (current: unknown) => T | null;
    write: (base: T, draft: D, version: TVersion) => Promise<TWriteResult<T>>;
    recreate?: (draft: D) => Promise<TWriteResult<T>>;
    onChange?: () => void;
    onGone?: () => void;
    // the draft was set back to a base: loaded, discarded or saved
    onReset?: () => void;
    // session-storage key of the draft; a function for a resource that is reused across selections
    persistKey?: string | ((base: T) => string);
    // fits a draft read back from session storage to the current base, or rejects it with null
    reviveDraft?: (stored: D, base: T) => D | null;
    // what of the draft goes into session storage
    storedDraft?: (draft: D) => D;
};

type TStoredBase<D> = Pick<TStoredDraft<D>, 'baseVersion' | 'base'>;

type TRemoved = TOkDto & { cleared?: TClearedReferenceDto[] };

export class DraftResource<T extends TVersionedBase, D> {
    base: T | null = null;
    draft: D | null = null;
    stale: TStale<T> | null = null;
    saving = false;
    loading = false;
    restored = false;
    diagnostics: TDiagnosticDto[] = [];
    references: TReferenceDto[] | null = null;
    cleared: TClearedReferenceDto[] | null = null;
    info: string | null = null;
    loadError: string | null = null;
    saveError: string | null = null;

    private readonly options: TDraftResourceOptions<T, D>;
    // a write answered after the selection changed must not land in the new one
    private readonly latest = new Latest();
    private readonly writer = new DraftWriter();
    // a restored draft in conflict stays stored against its old base, so a second reload still shows the conflict
    private conflictBase: TStoredBase<D> | null = null;

    constructor(options: TDraftResourceOptions<T, D>) {
        this.options = options;
        makeAutoObservable<DraftResource<T, D>, 'options' | 'latest' | 'writer' | 'conflictBase'>(
            this,
            {
                options: false,
                latest: false,
                writer: false,
                conflictBase: false,
                base: observable.ref,
                draft: observable.ref,
                stale: observable.ref,
                diagnostics: observable.ref,
                references: observable.ref,
                cleared: observable.ref,
            },
            { autoBind: true }
        );
    }

    get dirty(): boolean {
        if (this.draft === null) return false;
        if (this.stale?.current === null) return true;
        return this.base !== null && !this.options.sameDraft(this.draft, this.options.toDraft(this.base));
    }

    get status(): TResourceStatus {
        if (this.base) return 'ready';
        if (this.loadError !== null) return 'error';
        return this.loading ? 'loading' : 'idle';
    }

    get canRecreate(): boolean {
        return this.options.recreate !== undefined;
    }

    reset() {
        this.latest.invalidate();
        this.writer.flush();
        this.base = null;
        this.draft = null;
        this.resolveStale();
        this.loading = false;
        this.restored = false;
        this.diagnostics = [];
        this.references = null;
        this.cleared = null;
        this.info = null;
        this.loadError = null;
        this.saveError = null;
    }

    startLoading() {
        this.loading = true;
        this.loadError = null;
    }

    // without a draft, an unsaved draft of this base in session storage comes back
    load(base: T, draft?: D, stale: TStale<T> | null = null) {
        this.loading = false;
        this.loadError = null;
        this.restored = false;
        this.conflictBase = null;
        this.base = base;
        this.stale = stale;
        this.diagnostics = [];
        this.draft = draft ?? this.restore(base) ?? this.options.toDraft(base);
        this.options.onReset?.();
        this.changed();
    }

    clear() {
        this.latest.invalidate();
        this.base = null;
        this.draft = null;
        this.resolveStale();
        this.restored = false;
        this.diagnostics = [];
    }

    edit(draft: D) {
        if (this.draft === null) return;
        this.draft = draft;
        this.changed();
    }

    discard() {
        if (!this.base) return;
        this.forgetStored(this.base);
        this.draft = this.options.toDraft(this.base);
        if (this.stale?.current !== null) this.resolveStale();
        this.restored = false;
        this.diagnostics = [];
        this.options.onReset?.();
        this.changed();
    }

    markDeleted() {
        if (this.draft !== null) this.stale = { current: null };
    }

    external(current: T | null, force = false) {
        const base = this.base;
        if (current && base && current.version === base.version && !force) return;
        if (current && base && this.dirty && !force && this.sameContent(current, base)) {
            this.rebase(current);
            return;
        }
        if (this.dirty && !force) {
            this.stale = { current };
            return;
        }
        if (base) this.forgetStored(base);
        this.resolveStale();
        if (current === null) {
            this.gone();
            return;
        }
        this.load(current);
    }

    reload() {
        const stale = this.stale;
        if (!stale) return;
        if (this.base) this.forgetStored(this.base);
        this.resolveStale();
        this.restored = false;
        this.diagnostics = [];
        if (stale.current === null) this.gone();
        else this.load(stale.current);
    }

    save(): Promise<boolean> {
        if (!this.base || this.draft === null || this.saving) return Promise.resolve(false);
        return this.put(this.base.version);
    }

    // the server's value for every field I did not touch, mine for the rest
    keepMine(): Promise<boolean> {
        const { stale, base, draft } = this;
        if (!stale || draft === null || this.saving) return Promise.resolve(false);
        const current = stale.current;
        if (current === null) return this.recreate();
        const { toDraft } = this.options;
        this.draft = base ? mergeDraft(toDraft(base), draft, toDraft(current)).draft : draft;
        this.base = current;
        this.resolveStale();
        this.changed();
        return this.put(current.version);
    }

    async remove(call: (base: T) => Promise<TWriteResult<TRemoved>>): Promise<boolean> {
        const base = this.base;
        if (!base) return false;
        this.references = null;
        this.cleared = null;
        this.saveError = null;
        const result = await call(base);
        runInAction(() => {
            if (this.base !== base) return;
            if (result.status !== 'ok') {
                this.fail(result);
                return;
            }
            this.forgetStored(base);
            this.clear();
            this.cleared = result.value.cleared?.length ? result.value.cleared : null;
        });
        return result.status === 'ok';
    }

    showLoadError(message: string) {
        this.loading = false;
        this.loadError = message;
    }

    showInfo(message: string | null) {
        this.info = message;
    }

    dismissReferences() {
        this.references = null;
    }

    dismissCleared() {
        this.cleared = null;
    }

    dismissInfo() {
        this.info = null;
    }

    dismissRestored() {
        this.restored = false;
    }

    dismissLoadError() {
        this.loadError = null;
    }

    dismissSaveError() {
        this.saveError = null;
    }

    private resolveStale() {
        this.stale = null;
        this.conflictBase = null;
    }

    private sameContent(a: T, b: T): boolean {
        return this.options.sameDraft(this.options.toDraft(a), this.options.toDraft(b));
    }

    private rebase(current: T) {
        this.base = current;
        this.changed();
    }

    private gone() {
        if (this.base) this.forgetStored(this.base);
        this.base = null;
        this.draft = null;
        this.restored = false;
        this.options.onGone?.();
    }

    private async put(version: TVersion, retried = false): Promise<boolean> {
        const base = this.base;
        const draft = this.draft;
        if (!base || draft === null) return false;
        const isLatest = this.latest.capture();
        this.saving = true;
        this.saveError = null;
        this.info = null;
        this.references = null;
        this.diagnostics = [];
        try {
            const result = await this.options.write(base, draft, version);
            if (result.status === 'ok') {
                runInAction(() => {
                    if (!isLatest()) return;
                    this.resolveStale();
                    this.restored = false;
                    // input typed while the request was in flight stays in the draft
                    const typedMeanwhile = this.draft !== draft;
                    this.base = result.value;
                    if (!typedMeanwhile) this.draft = this.options.toDraft(result.value);
                    this.options.onReset?.();
                    this.changed();
                });
                return true;
            }
            const current = result.status === 'stale' ? this.options.parseCurrent(result.current) : null;
            if (!retried && current && this.base === base && this.sameContent(current, base)) {
                // only the file around the resource changed (a sibling, our own literal write)
                runInAction(() => this.rebase(current));
                return await this.put(current.version, true);
            }
            runInAction(() => {
                if (isLatest()) this.fail(result);
            });
            return false;
        } finally {
            runInAction(() => {
                this.saving = false;
            });
        }
    }

    private async recreate(): Promise<boolean> {
        const draft = this.draft;
        const recreate = this.options.recreate;
        if (draft === null || !recreate) return false;
        this.saving = true;
        this.saveError = null;
        try {
            const result = await recreate(draft);
            runInAction(() => {
                if (result.status !== 'ok') {
                    this.fail(result);
                    return;
                }
                if (this.base) this.forgetStored(this.base);
                this.load(result.value, this.options.toDraft(result.value));
            });
            return result.status === 'ok';
        } finally {
            runInAction(() => {
                this.saving = false;
            });
        }
    }

    private fail(failure: TWriteFailure) {
        switch (failure.status) {
            case 'stale':
                this.stale = { current: this.options.parseCurrent(failure.current) };
                return;
            case 'invalid':
                this.diagnostics = failure.diagnostics;
                return;
            case 'referenced':
                this.references = failure.references;
                return;
            case 'exists':
            case 'error':
                this.saveError = failure.message;
        }
    }

    private changed() {
        this.persist();
        this.options.onChange?.();
    }

    private persistKeyOf(base: T): string | null {
        const { persistKey } = this.options;
        if (persistKey === undefined) return null;
        return typeof persistKey === 'string' ? persistKey : persistKey(base);
    }

    private toStored(draft: D): D {
        return this.options.storedDraft ? this.options.storedDraft(draft) : draft;
    }

    private persist() {
        const { base, draft } = this;
        if (!base || draft === null) return;
        const stored = this.toStored(draft);
        const baseDraft = this.toStored(this.options.toDraft(base));
        const key = this.persistKeyOf(base);
        if (this.options.sameDraft(stored, baseDraft)) {
            this.restored = false;
            if (key !== null) this.writer.clear(key);
            return;
        }
        if (key === null) return;
        const storedBase =
            this.stale && this.conflictBase ? this.conflictBase : { baseVersion: base.version, base: baseDraft };
        this.writer.write(key, { ...storedBase, draft: stored });
    }

    private forgetStored(base: T) {
        const key = this.persistKeyOf(base);
        if (key !== null) this.writer.clear(key);
    }

    private restore(base: T): D | null {
        const key = this.persistKeyOf(base);
        if (key === null) return null;
        const stored = readDraft<D>(key);
        if (!stored) return null;
        const revive = (draft: D) => (this.options.reviveDraft ? this.options.reviveDraft(draft, base) : draft);
        const mine = revive(stored.draft);
        const old = revive(stored.base);
        if (mine === null || old === null) {
            this.writer.clear(key);
            return null;
        }
        if (stored.baseVersion === base.version) return mine;
        const merged = mergeDraft(old, mine, this.options.toDraft(base));
        if (merged.conflicts.length > 0) {
            this.stale = { current: base };
            this.conflictBase = { baseVersion: stored.baseVersion, base: old };
        } else {
            this.restored = true;
        }
        return merged.draft;
    }
}
