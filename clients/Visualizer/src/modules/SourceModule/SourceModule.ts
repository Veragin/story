import type { TSourceDto, TSourceOwner, TVersion } from '@story/protocol';
import type { StoryEvents } from '../../core/events/StoryEvents';
import type { TSourceApi } from './sourceApi';

type TSourceModuleOptions = {
    api: TSourceApi;
    events?: StoryEvents;
};

export class SourceModule {
    private readonly api: TSourceApi;
    private readonly events?: StoryEvents;

    constructor({ api, events }: TSourceModuleOptions) {
        this.api = api;
        this.events = events;
    }

    get = (owner: TSourceOwner, id: string): Promise<TSourceDto> => this.api.getSource({ owner, id });

    save = (owner: TSourceOwner, id: string, version: TVersion, text: string): Promise<TSourceDto> =>
        this.api.updateSource({ owner, id }, { version, text });

    watch = (owner: TSourceOwner, id: string, onChange: () => void): (() => void) => {
        const { events } = this;
        if (!events) return () => {};
        const releases = [events.subscribe({ kind: owner, id }, onChange), events.onResync(onChange)];
        return () => releases.forEach((release) => release());
    };
}
