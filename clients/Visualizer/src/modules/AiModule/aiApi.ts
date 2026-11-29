import { buildPath } from '@story/protocol';
import type { TCreateEventSource, TStreamAuth } from '../../core/events/ReconnectingEventSource';
import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';
import { STORY_ID } from '../../core/story';
import { openAiEvents, type TAiEventListener, type TAiEventsConnection } from './aiEvents';

export type TAiStreamOptions = {
    storyId?: string;
    // `null` never opens a stream; `undefined` means the browser default
    createEventSource?: TCreateEventSource | null;
    streamAuth?: (probe: () => Promise<unknown>) => TStreamAuth;
};

export const createAiApi = (
    request: TRequest,
    { storyId = STORY_ID, createEventSource, streamAuth }: TAiStreamOptions = {}
) => ({
    getAi: routeCall(request, 'getAi'),
    aiEvents: (onEvent: TAiEventListener): TAiEventsConnection =>
        openAiEvents({
            url: buildPath(storyId, 'aiEvents', {}),
            onEvent,
            createEventSource,
            auth: streamAuth?.(() => request('getAi', {})),
        }),
    sendAiMessage: routeCallWithBody(request, 'sendAiMessage'),
    interruptAi: routeCall(request, 'interruptAi'),
    listAiSessions: routeCall(request, 'listAiSessions'),
    resumeAi: routeCallWithBody(request, 'resumeAi'),
    clearAi: routeCall(request, 'clearAi'),
});

export type TAiApi = ReturnType<typeof createAiApi>;
