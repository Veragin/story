import { makeAutoObservable } from 'mobx';
import { errorMessage } from './http/errorMessage';

export type TAutoSaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

export type TStaleResolution = 'retry' | 'settled';

export type TAutoSaverOptions = {
    delayMs: number;
    maxStaleRetries: number;
    save: () => Promise<void>;
    onStale: (error: unknown) => TStaleResolution | null | Promise<TStaleResolution | null>;
    afterSave?: () => Promise<void>;
    onError?: (error: unknown) => void;
};

export class AutoSaver {
    status: TAutoSaveStatus = 'idle';
    error: string | null = null;

    private dirty = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private saving: Promise<void> | null = null;

    constructor(private readonly options: TAutoSaverOptions) {
        makeAutoObservable<AutoSaver, 'options' | 'dirty' | 'timer' | 'saving'>(
            this,
            {
                options: false,
                dirty: false,
                timer: false,
                saving: false,
                isDirty: false,
                isSaving: false,
                hasUnsavedChanges: false,
            },
            { autoBind: true }
        );
    }

    get isDirty(): boolean {
        return this.dirty;
    }

    get isSaving(): boolean {
        return this.saving !== null;
    }

    get hasUnsavedChanges(): boolean {
        return this.dirty || this.saving !== null;
    }

    markDirty() {
        this.dirty = true;
        this.schedule();
    }

    markClean() {
        this.dirty = false;
    }

    async flush(): Promise<void> {
        this.clearTimer();
        if (this.saving) await this.saving;
        if (this.dirty) await this.save();
    }

    retry(): Promise<void> {
        this.dirty = true;
        return this.flush();
    }

    cancel() {
        this.clearTimer();
        this.dirty = false;
    }

    async save(): Promise<void> {
        if (this.saving) {
            await this.saving;
            if (this.dirty && !this.timer) return this.save();
            return;
        }
        if (!this.dirty) return;
        this.saving = this.run();
        try {
            await this.saving;
        } finally {
            this.saving = null;
        }
        await this.options.afterSave?.();
        if (this.dirty && !this.timer && this.status !== 'error') this.schedule();
    }

    private schedule() {
        this.clearTimer();
        this.setStatus('pending');
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.save();
        }, this.options.delayMs);
    }

    private clearTimer() {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
    }

    private async run(): Promise<void> {
        for (let attempt = 0; ; attempt++) {
            this.dirty = false;
            this.setStatus('saving');
            try {
                await this.options.save();
                this.setStatus(this.dirty ? 'pending' : 'saved');
                return;
            } catch (e) {
                this.dirty = true;
                let failure = e;
                let resolution: TStaleResolution | null = null;
                if (attempt < this.options.maxStaleRetries) {
                    try {
                        resolution = await this.options.onStale(e);
                    } catch (mergeError) {
                        failure = mergeError;
                    }
                }
                if (resolution === 'retry') continue;
                if (resolution === 'settled') {
                    this.dirty = false;
                    this.setStatus('saved');
                    return;
                }
                this.setStatus('error', errorMessage(failure));
                this.options.onError?.(failure);
                return;
            }
        }
    }

    private setStatus(status: TAutoSaveStatus, error: string | null = null) {
        this.status = status;
        this.error = error;
    }
}
