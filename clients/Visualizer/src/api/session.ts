import { AuthStore } from './auth';
import type { THttpApiOptions } from './httpApi';
import { StoryEvents } from '../core/events/StoryEvents';
import type { TStreamAuth } from '../core/events/ReconnectingEventSource';
import { createRequest } from '../core/http/request';
import { goToLanding, STORY_ID } from '../core/story';

const useMock = import.meta.env.VITE_VISUALIZER_API === 'mock';

// no 401 handling: these must not open the login prompt themselves
const plainRequest = createRequest();

export const auth = new AuthStore(STORY_ID, {
    login: (password) => plainRequest('login', { storyId: STORY_ID }, { password }),
    storyName: async () => (await plainRequest('listStories', {})).find((s) => s.id === STORY_ID)?.name ?? null,
    onCancel: goToLanding,
    requestReset: (email) => plainRequest('requestPasswordReset', { storyId: STORY_ID }, { email }),
});

export const streamAuth = (probe: () => Promise<unknown>): TStreamAuth => ({
    probe,
    onLogin: (listener) => auth.onLogin(listener),
});

export const storyEvents = new StoryEvents(
    useMock ? { createEventSource: null } : { auth: streamAuth(() => request('getStoryInfo', {})) }
);

export const HTTP_OPTIONS: THttpApiOptions = {
    onSaved: (version) => storyEvents.markSaved(version),
    onMutation: () => storyEvents.hold(),
    onStoryWrite: () => storyEvents.notifyWrite(),
    onUnauthorized: (error) => auth.requireLogin(error),
};

export const request = createRequest(HTTP_OPTIONS);
