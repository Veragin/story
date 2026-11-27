import { AI_SSE_EVENT, type TAiEvent } from '@story/protocol';
import { eventData, isEventOfType } from '../../core/events/eventData';
import {
    defaultCreateEventSource,
    ReconnectingEventSource,
    type TCreateEventSource,
    type TStreamAuth,
} from '../../core/events/ReconnectingEventSource';

export type TAiEventListener = (event: TAiEvent) => void;

export type TAiEventsConnection = {
    close(): void;
};

export type TAiEventsOptions = {
    url: string;
    onEvent: TAiEventListener;
    createEventSource?: TCreateEventSource | null;
    reconnectMinMs?: number;
    reconnectMaxMs?: number;
    auth?: TStreamAuth;
};

const AI_EVENT_TYPES: readonly TAiEvent['type'][] = ['snapshot', 'status', 'message', 'activity', 'usage'];

export const isAiEvent = (value: unknown): value is TAiEvent => isEventOfType(value, AI_EVENT_TYPES);

const NO_CONNECTION: TAiEventsConnection = { close: () => {} };

export const openAiEvents = ({
    url,
    onEvent,
    createEventSource = defaultCreateEventSource(),
    reconnectMinMs = 1000,
    reconnectMaxMs = 15_000,
    auth,
}: TAiEventsOptions): TAiEventsConnection => {
    if (!createEventSource) return NO_CONNECTION;
    const stream: ReconnectingEventSource = new ReconnectingEventSource({
        url,
        createEventSource,
        reconnectMinMs,
        reconnectMaxMs,
        auth,
        onConnecting: () => {},
        onReconnecting: () => {},
        listen: (source) =>
            source.addEventListener(AI_SSE_EVENT, (e) => {
                stream.resetBackoff();
                const data = eventData(e);
                if (isAiEvent(data)) onEvent(data);
                else console.error('[ai/events] bad event', data);
            }),
    });
    stream.connect();
    return { close: () => stream.close() };
};
