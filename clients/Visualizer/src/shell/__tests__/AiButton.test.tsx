import '@story/shared';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { TStoryInfoDto } from '@story/protocol';
import { ModulesContext } from '../../app/useModules';
import { $, get, mountAsync, unmount } from '../../test-utils/dom';
import { AI_OPEN_KEY } from '../../modules/AiModule/AiModule';
import { createMockModules, settle } from '../../test-utils/mockModules';
import { removeUiState } from '../../core/uiState';
import { AiButton } from '../AiButton';

describe('AiButton', () => {
    afterEach(() => {
        unmount();
        removeUiState(AI_OPEN_KEY);
    });

    const render = async ({ aiFeature = true, aiAvailable = true } = {}) => {
        const { api, modules } = createMockModules({ aiAvailable });
        const story = await api.getStoryInfo();
        const info: TStoryInfoDto =
            story.access === 'edit' ? { ...story, aiFeature } : story;
        await mountAsync(
            <ModulesContext.Provider value={modules}>
                <AiButton info={{ info }} />
            </ModulesContext.Provider>
        );
        await act(settle);
        return modules.ai;
    };

    const button = () => $<HTMLButtonElement>('button[aria-label="AI agent"]');

    it('shows with the story feature on and the agent available, and toggles the sidebar', async () => {
        const store = await render();
        expect(button()).not.toBeNull();
        expect(
            get('button[aria-label="AI agent"]').getAttribute('aria-pressed')
        ).toBe('false');
        act(() => get('button[aria-label="AI agent"]').click());
        expect(store.open).toBe(true);
        expect(
            get('button[aria-label="AI agent"]').getAttribute('aria-pressed')
        ).toBe('true');
    });

    it('is hidden when the story has no AI feature', async () => {
        await render({ aiFeature: false });
        expect(button()).toBeNull();
    });

    it('is hidden when the server cannot run agents', async () => {
        await render({ aiAvailable: false });
        expect(button()).toBeNull();
    });

    it('is hidden for a public (view-only) story info', async () => {
        const { modules } = createMockModules();
        await mountAsync(
            <ModulesContext.Provider value={modules}>
                <AiButton
                    info={{
                        info: {
                            access: 'public',
                            id: 'x',
                            name: 'X',
                            author: '',
                            description: '',
                        },
                    }}
                />
            </ModulesContext.Provider>
        );
        await act(settle);
        expect(button()).toBeNull();
    });
});
