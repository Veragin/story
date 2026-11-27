import { legacyBackend } from '../app/modules';
import type { TVisualizerApi } from './types';

export { createMockApi, type TMockApi } from './mockApi';
export { createMockSeed } from './mockData';
export { goToLanding, landingUrl, playerUrl, STORY_ID } from '../core/story';
export type { TStoryImageFile, TVisualizerApi } from './types';

const { api: legacyApi, events } = legacyBackend();

export const api: TVisualizerApi = legacyApi;
export const storyEvents = events;
