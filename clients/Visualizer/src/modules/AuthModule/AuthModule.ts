import { makeAutoObservable, observable } from 'mobx';
import type { TStoryAccessDto } from '@story/protocol';
import type { TStreamAuth } from '../../core/events/ReconnectingEventSource';
import { STORY_ID } from '../../core/story';
import type { TAuthApi } from './authApi';

type TAuthModuleOptions = {
    // on a request without the 401 prompt: these routes must not open it themselves
    api: TAuthApi;
    storyId?: string;
    onCancel?: () => void;
};

export class AuthModule {
    prompt: { storyName: string } | null = null;
    readonly storyId: string;

    private readonly api: TAuthApi;
    private readonly onCancel?: () => void;
    private waiting: { resolve: () => void; reject: (e: unknown) => void }[] = [];
    private loginListeners = new Set<() => void>();

    constructor({ api, storyId = STORY_ID, onCancel }: TAuthModuleOptions) {
        this.api = api;
        this.storyId = storyId;
        this.onCancel = onCancel;
        makeAutoObservable<AuthModule, 'api' | 'onCancel' | 'waiting' | 'loginListeners'>(
            this,
            { api: false, onCancel: false, waiting: false, loginListeners: false, prompt: observable.ref },
            { autoBind: true }
        );
    }

    requireLogin(reason?: unknown): Promise<void> {
        const wait = new Promise<void>((resolve, reject) =>
            this.waiting.push({ resolve, reject: () => reject(reason ?? new Error('Login cancelled')) })
        );
        if (!this.prompt) {
            this.setPrompt({ storyName: this.storyId });
            void this.loadStoryName();
        }
        return wait;
    }

    submit = async (password: string) => {
        await this.api.login({ storyId: this.storyId }, { password });
        this.settle(true);
        this.loginListeners.forEach((l) => l());
    };

    cancel = () => {
        this.settle(false);
        this.onCancel?.();
    };

    requestReset = async (email: string): Promise<void> => {
        await this.api.requestPasswordReset({ storyId: this.storyId }, { email });
    };

    getStoryAccess = (): Promise<TStoryAccessDto> => this.api.getStoryAccess({ storyId: this.storyId });

    onLogin(listener: () => void): () => void {
        this.loginListeners.add(listener);
        return () => {
            this.loginListeners.delete(listener);
        };
    }

    streamAuth(probe: () => Promise<unknown>): TStreamAuth {
        return { probe, onLogin: this.onLogin };
    }

    private async loadStoryName() {
        try {
            const stories = await this.api.listStories({});
            const name = stories.find((s) => s.id === this.storyId)?.name;
            if (name && this.prompt) this.setPrompt({ storyName: name });
        } catch {
            // the prompt works without the name
        }
    }

    private settle(loggedIn: boolean) {
        const waiting = this.waiting.splice(0);
        this.setPrompt(null);
        for (const w of waiting) {
            if (loggedIn) w.resolve();
            else w.reject(undefined);
        }
    }

    private setPrompt(prompt: { storyName: string } | null) {
        this.prompt = prompt;
    }
}
