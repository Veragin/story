import { makeAutoObservable, observable } from 'mobx';
import type { TEditStoryInfoDto, TProjectDto, TStoryInfoDto, TUpdateStoryBody } from '@story/protocol';
import type { AuthModule } from '../AuthModule/AuthModule';
import type { TStoryApi } from './storyApi';

type TStoryModuleOptions = {
    api: TStoryApi;
    auth: Pick<AuthModule, 'requireLogin'>;
};

export class StoryModule {
    info: TStoryInfoDto | null = null;

    private readonly api: TStoryApi;
    private readonly auth: Pick<AuthModule, 'requireLogin'>;
    private loading: Promise<void> | null = null;

    constructor({ api, auth }: TStoryModuleOptions) {
        this.api = api;
        this.auth = auth;
        makeAutoObservable<StoryModule, 'api' | 'auth' | 'loading'>(
            this,
            { api: false, auth: false, loading: false, info: observable.ref },
            { autoBind: true }
        );
    }

    load(): Promise<void> {
        this.loading ??= this.fetchInfo();
        return this.loading;
    }

    reload(): Promise<void> {
        this.loading = this.fetchInfo();
        return this.loading;
    }

    getProject(): Promise<TProjectDto> {
        return this.api.getProject({});
    }

    async loadEditInfo(): Promise<TEditStoryInfoDto> {
        const info = await this.api.getStoryInfo({});
        if (info.access === 'edit') return this.apply(info);
        await this.auth.requireLogin();
        const unlocked = await this.api.getStoryInfo({});
        if (unlocked.access === 'edit') return this.apply(unlocked);
        throw new Error(_('The story settings need the story password.'));
    }

    async updateInfo(body: TUpdateStoryBody): Promise<TEditStoryInfoDto> {
        return this.apply(await this.api.updateStoryInfo({}, body));
    }

    private async fetchInfo() {
        try {
            this.apply(await this.api.getStoryInfo({}));
        } catch (e: unknown) {
            this.loading = null;
            console.error('[story] could not load the story info', e);
        }
    }

    private apply<T extends TStoryInfoDto>(info: T): T {
        this.info = info;
        document.title = `${info.name} · Visualizer`;
        return info;
    }
}
