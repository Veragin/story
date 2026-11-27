import { AuthStore } from './auth';
import { createHttpApi } from './httpApi';
import { createRequest } from '../core/http/request';
import { createMockApi } from './mockApi';
import { goToLanding, STORY_ID } from '../core/story';
import type { TVisualizerApi } from './types';
import { StoryEvents } from '../core/events/StoryEvents';

export { createMockApi, type TMockApi } from './mockApi';
export { createMockSeed } from './mockData';
export { goToLanding, landingUrl, playerUrl, STORY_ID } from '../core/story';
export type { TStoryImageFile, TVisualizerApi } from './types';

const useMock = import.meta.env.VITE_VISUALIZER_API === 'mock';

// no 401 handling: these must not open the login prompt themselves
const plainRequest = createRequest();

export const auth = new AuthStore(STORY_ID, {
    login: (password) => plainRequest('login', { storyId: STORY_ID }, { password }),
    storyName: async () => (await plainRequest('listStories', {})).find((s) => s.id === STORY_ID)?.name ?? null,
    onCancel: goToLanding,
    requestReset: (email) => plainRequest('requestPasswordReset', { storyId: STORY_ID }, { email }),
});

const onLogin = (listener: () => void) => auth.onLogin(listener);

export const storyEvents = new StoryEvents(
    useMock ? { createEventSource: null } : { auth: { probe: () => httpApi.getStoryInfo(), onLogin } }
);

const httpApi: TVisualizerApi = createHttpApi({
    onSaved: (version) => storyEvents.markSaved(version),
    onMutation: () => storyEvents.hold(),
    onStoryWrite: () => storyEvents.notifyWrite(),
    onUnauthorized: (error) => auth.requireLogin(error),
    onLogin,
});

const mockApi = createMockApi({ events: storyEvents });

export const api: TVisualizerApi = useMock ? mockApi : httpApi;
