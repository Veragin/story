import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { TDiagnosticDto, TSourceDto, TSourceOwner } from '@story/protocol';
import type { TModules } from '../../app/useModules';
import type { SourceModule } from '../../modules/SourceModule/SourceModule';
import { isStaleError } from '../../core/http/staleConflict';
import { isSourceDto } from '../../domain/dtoGuards';
import { errorMessage } from '../../core/http/errorMessage';
import { ApiError } from '../../core/http/ApiError';
import { Subscriptions } from '../../core/events/Subscriptions';

type TSourceEditorOptions = {
    owner: TSourceOwner;
    id: string;
    modules: Pick<TModules, 'source'>;
};

export class SourceEditorStore {
    readonly owner: TSourceOwner;
    readonly id: string;
    base: TSourceDto | null = null;
    text = '';
    loadError: string | null = null;
    error: string | null = null;
    saving = false;
    diagnostics: TDiagnosticDto[] = [];
    // `current: null` means deleted on disk
    conflict: { current: TSourceDto | null } | null = null;
    private readonly sources: SourceModule;
    private readonly subscriptions: Subscriptions;

    constructor({ owner, id, modules }: TSourceEditorOptions) {
        this.owner = owner;
        this.id = id;
        this.sources = modules.source;
        this.subscriptions = new Subscriptions({
            acquire: () => [this.sources.watch(owner, id, () => void this.onExternal())],
            onStart: () => void this.load(),
        });
        makeAutoObservable<SourceEditorStore, 'sources'>(
            this,
            { sources: false, base: observable.ref, diagnostics: observable.ref, conflict: observable.ref },
            { autoBind: true }
        );
    }

    get dirty() {
        return this.base !== null && this.text !== this.base.text;
    }

    get fileDiagnostics() {
        return this.diagnostics.filter((d) => d.file === this.base?.file);
    }

    get otherDiagnostics() {
        return this.diagnostics.filter((d) => d.file !== this.base?.file);
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    async load() {
        try {
            const source = await this.sources.get(this.owner, this.id);
            this.take(source);
        } catch (e) {
            runInAction(() => (this.loadError = errorMessage(e)));
        }
    }

    setText(text: string) {
        this.text = text;
    }

    async save(): Promise<boolean> {
        if (!this.base || this.saving || this.conflict) return false;
        if (!this.dirty) return true;
        runInAction(() => {
            this.saving = true;
            this.error = null;
        });
        try {
            const saved = await this.sources.save(this.owner, this.id, this.base.version, this.text);
            this.take(saved);
            return true;
        } catch (e) {
            runInAction(() => {
                if (e instanceof ApiError && e.isInvalid) {
                    this.diagnostics = e.diagnostics;
                    this.error = e.diagnostics.length === 0 ? e.message : null;
                } else if (isStaleError(e, isSourceDto)) {
                    this.conflict = { current: e.current };
                } else {
                    this.error = errorMessage(e);
                }
            });
            return false;
        } finally {
            runInAction(() => (this.saving = false));
        }
    }

    reloadFromDisk() {
        const current = this.conflict?.current;
        if (!current) return;
        this.take(current);
    }

    async keepMine() {
        const current = this.conflict?.current;
        if (!current) return;
        runInAction(() => {
            this.base = current;
            this.conflict = null;
        });
        await this.save();
    }

    async onExternal() {
        // a save in flight wins; this may be its own echo
        if (this.saving || !this.base) return;
        let current: TSourceDto | null;
        try {
            current = await this.sources.get(this.owner, this.id);
        } catch (e) {
            if (!(e instanceof ApiError && e.isNotFound)) return;
            current = null;
        }
        if (this.saving || current?.version === this.base.version) return;
        if (current && !this.dirty) this.take(current);
        else runInAction(() => (this.conflict = { current }));
    }

    private take(source: TSourceDto) {
        this.base = source;
        this.text = source.text;
        this.conflict = null;
        this.diagnostics = [];
        this.error = null;
        this.loadError = null;
    }
}
