import {
    buildPath,
    RESOURCE_KINDS,
    SSE_EVENT,
    STORY_EVENT_REASONS,
    type TChangeEvent,
    type TResourceKind,
    type TStoryEvent,
    type TVersion,
} from '@story/protocol';
import { isOneOf, isRecord } from '@story/shared';
import { STORY_ID } from '../story';
import { eventData, isEventOfType } from './eventData';
import { matchesFilter, type TEventFilter, type TEventListener } from './eventFilter';
import {
    defaultCreateEventSource,
    ReconnectingEventSource,
    type TCreateEventSource,
    type TStreamAuth,
} from './ReconnectingEventSource';

export type TConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting';

export type TStoryEventsOptions = {
    url?: string;
    // `null` never opens a stream; `undefined` means the browser default
    createEventSource?: TCreateEventSource | null;
    savedTtlMs?: number;
    holdMaxMs?: number;
    reconnectMinMs?: number;
    reconnectMaxMs?: number;
    auth?: TStreamAuth;
};

const addTo = <T>(set: Set<T>, entry: T): (() => void) => {
    set.add(entry);
    return () => {
        set.delete(entry);
    };
};

const isChangeEvent = (value: unknown): value is TChangeEvent =>
    isRecord(value) &&
    isOneOf(value.kind, RESOURCE_KINDS) &&
    typeof value.id === 'string' &&
    (value.version === null || typeof value.version === 'string');

const isStoryEvent = (value: unknown): value is TStoryEvent =>
    isEventOfType(value, ['story']) && isOneOf(value.reason, STORY_EVENT_REASONS);

export class StoryEvents {
    private readonly savedTtlMs: number;
    private readonly stream: ReconnectingEventSource | null;

    private listeners = new Set<{ filter: TEventFilter; listener: TEventListener }>();
    private resyncListeners = new Set<() => void>();
    private statusListeners = new Set<(status: TConnectionStatus) => void>();
    private writeListeners = new Set<() => void>();
    private saved = new Map<TVersion, number>();
    private readonly holdMaxMs: number;
    private holds = 0;
    private held: TChangeEvent[] = [];
    private connectedOnce = false;
    private _status: TConnectionStatus = 'idle';

    constructor({
        url = buildPath(STORY_ID, 'events', {}),
        createEventSource = defaultCreateEventSource(),
        savedTtlMs = 30_000,
        holdMaxMs = 30_000,
        reconnectMinMs = 1000,
        reconnectMaxMs = 15_000,
        auth,
    }: TStoryEventsOptions = {}) {
        this.savedTtlMs = savedTtlMs;
        this.holdMaxMs = holdMaxMs;
        this.stream = createEventSource
            ? new ReconnectingEventSource({
                  url,
                  createEventSource,
                  reconnectMinMs,
                  reconnectMaxMs,
                  auth,
                  onConnecting: () => this.setStatus(this.connectedOnce ? 'reconnecting' : 'connecting'),
                  onReconnecting: () => this.setStatus('reconnecting'),
                  listen: (source) => {
                      source.addEventListener(SSE_EVENT.hello, () => {
                          this.stream?.resetBackoff();
                          this.setStatus('open');
                          if (this.connectedOnce) this.resyncListeners.forEach((l) => l());
                          this.connectedOnce = true;
                      });
                      source.addEventListener(SSE_EVENT.change, (e) => {
                          try {
                              const data = eventData(e);
                              if (isChangeEvent(data)) this.dispatch(data);
                              else console.error('[StoryEvents] bad event', data);
                          } catch (err) {
                              console.error('[StoryEvents] bad event', err);
                          }
                      });
                      source.addEventListener(SSE_EVENT.story, (e) => {
                          const data = eventData(e);
                          if (isStoryEvent(data)) this.storyChanged();
                          else console.error('[StoryEvents] bad story event', data);
                      });
                  },
              })
            : null;
    }

    get status() {
        return this._status;
    }

    subscribe(filter: TEventFilter | TResourceKind | '*', listener: TEventListener): () => void {
        const entry = { filter: typeof filter === 'string' ? { kind: filter } : filter, listener };
        const unsubscribe = addTo(this.listeners, entry);
        this.connect();
        return unsubscribe;
    }

    onResync(listener: () => void): () => void {
        return addTo(this.resyncListeners, listener);
    }

    // own successful writes; their SSE echo is dropped, so it can't tell
    onWrite(listener: () => void): () => void {
        return addTo(this.writeListeners, listener);
    }

    notifyWrite() {
        this.writeListeners.forEach((l) => l());
    }

    // the whole story changed (a git pull or checkout): every store refetches as after a reconnect
    storyChanged() {
        this.resyncListeners.forEach((l) => l());
    }

    onStatus(listener: (status: TConnectionStatus) => void): () => void {
        return addTo(this.statusListeners, listener);
    }

    markSaved(version: TVersion) {
        this.saved.set(version, Date.now() + this.savedTtlMs);
    }

    // a save's echo can beat its response, so events wait until `markSaved` has the version
    hold(): () => void {
        this.holds++;
        let released = false;
        const release = () => {
            if (released) return;
            released = true;
            clearTimeout(timer);
            this.holds--;
            if (this.holds > 0) return;
            const held = this.held;
            this.held = [];
            held.forEach((e) => this.dispatch(e));
        };
        const timer = setTimeout(release, this.holdMaxMs);
        return release;
    }

    dispatch(event: TChangeEvent) {
        if (this.holds > 0) {
            this.held.push(event);
            return;
        }
        const now = Date.now();
        for (const [v, until] of this.saved) if (until < now) this.saved.delete(v);
        if (event.version && this.saved.has(event.version)) {
            this.saved.delete(event.version);
            return;
        }
        for (const { filter, listener } of [...this.listeners]) {
            if (!matchesFilter(filter, event)) continue;
            try {
                listener(event);
            } catch (e) {
                console.error('[StoryEvents] listener failed', e);
            }
        }
    }

    connect() {
        this.stream?.connect();
    }

    close() {
        this.stream?.close();
        this.setStatus('idle');
    }

    private setStatus(status: TConnectionStatus) {
        if (status === this._status) return;
        this._status = status;
        this.statusListeners.forEach((l) => l(status));
    }
}
