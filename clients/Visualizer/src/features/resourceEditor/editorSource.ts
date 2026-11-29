export interface IEditorSource {
    readonly dirty: boolean;
    readonly saving: boolean;
    readonly stale: unknown;
    discard(): void;
    save(): Promise<boolean>;
}

export interface IConflictSource {
    readonly stale: { readonly current: unknown } | null;
    readonly saving: boolean;
    readonly canRecreate: boolean;
    reload(): void;
    keepMine(): Promise<boolean>;
}

export interface IRestoredSource {
    readonly restored: boolean;
    readonly saving: boolean;
    discard(): void;
    dismissRestored(): void;
}
