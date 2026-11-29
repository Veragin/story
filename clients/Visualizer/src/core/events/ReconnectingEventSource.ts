export type TEventSourceLike = Pick<EventSource, 'close' | 'readyState'> & {
    addEventListener: (type: string, listener: (event: Event) => void) => void;
    onerror: ((this: EventSource, ev: Event) => unknown) | null;
};

export type TCreateEventSource = (url: string) => TEventSourceLike;

export type TStreamAuth = {
    // an `EventSource` can't see a 401, so a plain request has to trigger the login prompt
    probe: () => Promise<unknown>;
    onLogin?: (listener: () => void) => () => void;
};

export type TReconnectingEventSourceOptions = {
    url: string;
    createEventSource: TCreateEventSource;
    reconnectMinMs: number;
    reconnectMaxMs: number;
    onConnecting: () => void;
    listen: (source: TEventSourceLike) => void;
    onReconnecting: () => void;
    auth?: TStreamAuth;
};

const EVENT_SOURCE_CLOSED = 2;

export const defaultCreateEventSource = (): TCreateEventSource | undefined =>
    typeof EventSource === 'undefined' ? undefined : (url) => new EventSource(url);

export class ReconnectingEventSource {
    private source: TEventSourceLike | null = null;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private reconnectDelay: number;
    private offLogin: (() => void) | null = null;

    constructor(private readonly options: TReconnectingEventSourceOptions) {
        this.reconnectDelay = options.reconnectMinMs;
    }

    connect() {
        if (this.source || this.reconnectTimer) return;
        const { url, createEventSource, onConnecting, listen, auth } = this.options;
        this.offLogin ??= auth?.onLogin?.(() => this.reconnectNow()) ?? null;
        onConnecting();
        const source = createEventSource(url);
        this.source = source;
        listen(source);
        source.onerror = () => {
            if (this.source !== source) return;
            // while CONNECTING the browser retries by itself; CLOSED means it gave up
            if (source.readyState === EVENT_SOURCE_CLOSED) {
                source.close();
                this.source = null;
                this.options.onReconnecting();
                this.reconnectTimer = setTimeout(() => {
                    this.reconnectTimer = null;
                    this.connect();
                }, this.reconnectDelay);
                this.reconnectDelay = Math.min(this.options.reconnectMaxMs, this.reconnectDelay * 2);
                void this.probe();
            } else {
                this.options.onReconnecting();
            }
        };
    }

    resetBackoff() {
        this.reconnectDelay = this.options.reconnectMinMs;
    }

    reconnectNow() {
        if (!this.reconnectTimer) return;
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        this.resetBackoff();
        this.connect();
    }

    close() {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        this.source?.close();
        this.source = null;
        this.offLogin?.();
        this.offLogin = null;
    }

    private async probe() {
        try {
            await this.options.auth?.probe();
        } catch {
            // the probe only exists for its 401 side effect
        }
    }
}
