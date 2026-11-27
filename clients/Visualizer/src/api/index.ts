import { legacyBackend } from '../app/modules';

export { createMockApi, type TMockApi } from './mockApi';
export { createMockSeed } from './mockData';
export { goToLanding, landingUrl, playerUrl, STORY_ID } from '../core/story';

const { events } = legacyBackend();

export const storyEvents = events;
