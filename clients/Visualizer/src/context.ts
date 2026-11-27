import { createSafeContext } from '@story/ui';
import type { TimeManager } from '@story/shared';
import type { TMentionStores } from './ai/aiMentions';
import { AiStore } from './ai/AiStore';
import { PassageIndex } from './ai/PassageIndex';
import { api, storyEvents, auth } from './api';
import { legacyBackend } from './app/modules';

export type TVisualizerStore = {
    timeManager: TimeManager;
};

export const [visualizerStoreContext, useVisualizerStore] =
    createSafeContext<TVisualizerStore>('VisualizerStoreContext');

const { entities } = legacyBackend().modules;

export const aiStore = new AiStore({
    api,
    auth,
    entities,
    passages: new PassageIndex({ api, events: storyEvents, entities }),
});

export const mentionStores: TMentionStores = { entities, passages: aiStore.passages };
