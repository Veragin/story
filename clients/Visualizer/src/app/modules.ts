import { createHttpApi } from '../api/httpApi';
import type { TMockApi } from '../api/mockApi';
import { HTTP_OPTIONS, storyEvents } from '../api/session';
import type { TVisualizerApi } from '../api/types';

export type TModules = Record<never, never>;

export const buildModules = (): TModules => ({});

type TBackend = { api: TVisualizerApi; modules: TModules };

let backend: TBackend | null = null;

const httpBackend = (): TBackend => ({ api: createHttpApi(HTTP_OPTIONS), modules: buildModules() });

const mockBackend = (mock: TMockApi): TBackend => ({ api: mock, modules: buildModules() });

export const legacyBackend = (): TBackend => (backend ??= httpBackend());

export const createModules = async (): Promise<TModules> => {
    if (import.meta.env.VITE_VISUALIZER_API === 'mock') {
        const { createMockApi } = await import('../api/mockApi');
        backend = mockBackend(createMockApi({ events: storyEvents }));
    }
    return legacyBackend().modules;
};
