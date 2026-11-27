import { legacyBackend } from '../app/modules';
import type { TVisualizerApi } from './types';

export { createMockApi, type TMockApi } from './mockApi';
export { createMockSeed } from './mockData';
export { auth, storyEvents } from './session';
export { goToLanding, landingUrl, playerUrl, STORY_ID } from '../core/story';
export type { TStoryImageFile, TVisualizerApi } from './types';

export const api: TVisualizerApi = legacyBackend().api;
