import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { TGitFileDto } from '@story/protocol';
import type { GitModule } from '../../modules/GitModule/GitModule';

export type TGitFileView = 'diff' | 'edit';

type TGitFileStoreOptions = {
    git: GitModule;
    path: string;
};

export class GitFileStore {
    readonly path: string;
    file: TGitFileDto | null = null;
    text = '';
    view: TGitFileView = 'diff';
    loadError: string | null = null;
    saveError: string | null = null;
    saving = false;
    // `current: null` means the change is gone (committed or discarded elsewhere)
    stale: { current: TGitFileDto | null } | null = null;
    private readonly git: GitModule;

    constructor({ git, path }: TGitFileStoreOptions) {
        this.git = git;
        this.path = path;
        makeAutoObservable<GitFileStore, 'git'>(
            this,
            { git: false, file: observable.ref, stale: observable.ref },
            { autoBind: true }
        );
    }

    get editable(): boolean {
        return typeof this.file?.text === 'string';
    }

    get dirty(): boolean {
        return this.editable && this.text !== this.file?.text;
    }

    async load() {
        const result = await this.git.readFile(this.path);
        runInAction(() => {
            if (result.ok) this.take(result.value);
            else this.loadError = result.message;
        });
    }

    setText(text: string) {
        this.text = text;
    }

    setView(view: TGitFileView) {
        this.view = view;
    }

    async save(): Promise<boolean> {
        if (!this.file || !this.editable || this.saving || this.stale) return false;
        if (!this.dirty) return true;
        runInAction(() => {
            this.saving = true;
            this.saveError = null;
        });
        const result = await this.git.saveFile(this.path, this.file.version, this.text);
        runInAction(() => {
            this.saving = false;
            if (result.ok) {
                this.take(result.value.file);
                this.view = 'diff';
            } else if (result.code === 'stale') {
                void this.loadStale();
            } else {
                this.saveError = result.message;
            }
        });
        return result.ok;
    }

    reload() {
        const current = this.stale?.current;
        if (current) this.take(current);
    }

    async keepMine() {
        const current = this.stale?.current;
        if (!current) return;
        runInAction(() => {
            this.file = current;
            this.stale = null;
        });
        await this.save();
    }

    private async loadStale() {
        const result = await this.git.readFile(this.path);
        runInAction(() => (this.stale = { current: result.ok ? result.value : null }));
    }

    private take(file: TGitFileDto) {
        this.file = file;
        this.text = file.text ?? '';
        this.stale = null;
        this.saveError = null;
        this.loadError = null;
    }
}
