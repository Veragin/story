import type { StoryEvents } from './StoryEvents';

type TRelease = () => void;

export type TSubscriptionsOptions = {
    events?: StoryEvents;
    subscribe?: (events: StoryEvents) => TRelease[];
    resync?: () => void;
    acquire?: () => TRelease[];
    onStart?: () => void;
};

export class Subscriptions {
    private count = 0;
    private releases: TRelease[] = [];

    constructor(private readonly options: TSubscriptionsOptions) {}

    get active(): boolean {
        return this.count > 0;
    }

    start = (): TRelease => {
        if (this.count++ === 0) this.open();
        let released = false;
        return () => {
            if (released) return;
            released = true;
            if (--this.count === 0) this.releases.splice(0).forEach((release) => release());
        };
    };

    private open() {
        const { events, subscribe, resync, acquire, onStart } = this.options;
        if (events) {
            this.releases.push(...(subscribe?.(events) ?? []));
            if (resync) this.releases.push(events.onResync(resync));
        }
        this.releases.push(...(acquire?.() ?? []));
        onStart?.();
    }
}
