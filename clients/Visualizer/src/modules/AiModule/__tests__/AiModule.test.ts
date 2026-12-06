import '@story/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TMockBackend } from '../../../app/mockBackend';
import { ApiError } from '../../../core/http/ApiError';
import { createMockModules, settle } from '../../../test-utils/mockModules';
import { getUiState, removeUiState } from '../../../core/uiState';
import type { TAiApi } from '../aiApi';
import { AI_OPEN_KEY, AiModule } from '../AiModule';
import { implementFromDescriptionCommand } from '../aiPrompts';

describe('AiModule', () => {
    let mock: TMockBackend;
    let api: TAiApi;
    let store: AiModule;
    let release: () => void;

    const create = (overrides: Partial<TAiApi> = {}, aiCredits = 10, aiStepMs = 0, aiImageGeneration = true) => {
        const modules = createMockModules({ aiCredits, aiStepMs, aiImageGeneration });
        mock = modules.api;
        api = Object.assign(mock.apis.ai, overrides);
        store = modules.modules.ai;
        release = store.start();
    };

    const openReady = async () => {
        store.setOpen(true);
        await settle();
        await vi.waitFor(() => expect(store.status).toBe('ready'));
    };

    const texts = () => store.messages.map((m) => m.text);

    const lastText = () => texts()[texts().length - 1];

    beforeEach(async () => {
        removeUiState(AI_OPEN_KEY);
        create();
        await settle();
    });

    afterEach(() => release());

    it('loads the agent state, connects while open and persists the open state', async () => {
        expect(store.available).toBe(true);
        expect(store.enabled).toBe(true);
        expect(store.credits).toBe(10);
        expect(store.visible).toBe(false);

        const aiEvents = vi.spyOn(api, 'aiEvents');
        await openReady();
        expect(aiEvents).toHaveBeenCalledTimes(1);
        expect(store.visible).toBe(true);
        expect(getUiState(AI_OPEN_KEY, null)).toBe(true);
        expect(new AiModule({ api, passages: store.passages }).open).toBe(true);

        store.setOpen(false);
        expect(getUiState(AI_OPEN_KEY, null)).toBe(false);
        expect((await api.getAi({})).status).toBe('stopped');
    });

    it('shows the sent message at once, without a duplicate when the server echoes it, then the reply', async () => {
        await openReady();
        store.setDraft('Please edit the start passage');
        const sending = store.send();
        expect(texts()).toEqual(['Please edit the start passage']);
        expect(store.draft).toBe('');
        expect(await sending).toBe(true);

        await vi.waitFor(() => expect(store.status).toBe('ready'));
        await settle();
        expect(texts()).toEqual(['Please edit the start passage', 'You said:\nPlease edit the start passage']);
        expect(store.messages.every((m) => !m.id.startsWith('local-'))).toBe(true);
        expect(store.credits).toBe(9);
        expect(store.touchedFiles).toEqual([]);
        expect(store.sessionId).toBeNull();
        expect((await api.getAi({})).sessionId).not.toBeNull();
    });

    it('keeps the sent message pending until the server echoes it, then shows only the echo', async () => {
        let resolve: () => void = () => {};
        release();
        create({
            sendAiMessage: async () => {
                await new Promise<void>((r) => (resolve = r));
                return { ok: true };
            },
        });
        await settle();
        store.applyEvent({ type: 'status', status: 'ready' });
        const sending = store.send('Hello');
        expect(store.messages).toHaveLength(1);
        expect(store.messages[0].id).toMatch(/^local-/);

        store.applyEvent({ type: 'message', message: { kind: 'user', id: 'srv-1', text: 'Hello', at: 'x' } });
        expect(store.messages.map((m) => m.id)).toEqual(['srv-1']);
        resolve();
        expect(await sending).toBe(true);
        expect(store.messages.map((m) => m.id)).toEqual(['srv-1']);
    });

    it('applies stream events: activity, status with a reason, usage and snapshots', () => {
        store.applyEvent({ type: 'status', status: 'busy' });
        expect(store.working).toBe(true);
        expect(store.locked).toBe(true);
        store.applyEvent({ type: 'activity', touchedFiles: ['data/a.ts', 'data/b.ts'] });
        expect(store.touchedFiles).toEqual(['data/a.ts', 'data/b.ts']);
        store.applyEvent({ type: 'activity', touchedFiles: [] });
        expect(store.touchedFiles).toEqual([]);
        store.applyEvent({
            type: 'usage',
            credits: 3,
            turnCredits: 2,
            tokens: { input: 1, output: 1, cacheRead: 0, cacheCreation: 0 },
        });
        expect(store.credits).toBe(3);
        store.applyEvent({ type: 'status', status: 'stopped', message: 'The story folder was replaced' });
        expect(store.statusMessage).toBe('The story folder was replaced');
        expect(store.working).toBe(false);

        store.applyEvent({
            type: 'snapshot',
            status: 'ready',
            credits: 0,
            sessionId: null,
            messages: [{ kind: 'system', id: 's1', text: 'hello', at: '2026-01-01T00:00:00Z' }],
            touchedFiles: [],
        });
        expect(texts()).toEqual(['hello']);
        expect(store.statusMessage).toBeNull();
        expect(store.noCredits).toBe(true);
    });

    it('keeps whether images can be generated', async () => {
        expect(store.imageGeneration).toBe(true);
        release();
        create({}, 10, 0, false);
        await settle();
        expect(store.imageGeneration).toBe(false);
        expect(store.enabled).toBe(true);
    });

    it('applies a credits event and a generated image charge', async () => {
        store.applyEvent({ type: 'credits', credits: 6 });
        expect(store.credits).toBe(6);

        await openReady();
        expect(store.credits).toBe(10);
        const generated = await mock.apis.image.generateImage(
            { owner: 'characters', id: 'thomas' },
            { prompt: 'Thomas waving', version: '' }
        );
        expect(generated.credits).toBe(6);
        await vi.waitFor(() => expect(store.credits).toBe(6));
    });

    it('handles the commands through the server', async () => {
        await openReady();
        await store.send('First prompt');
        await vi.waitFor(() => expect(store.status).toBe('ready'));
        await settle();

        await store.send('/help');
        await settle();
        expect(lastText()).toContain('/resume [n]');
        expect(lastText()).toContain('/implement-from-description <passage-id>');

        await store.send('/cost');
        await settle();
        expect(lastText()).toBe('Credits left: 9');

        await store.send('/clear');
        await settle();
        expect(store.messages).toEqual([]);
        expect(store.sessionId).toBeNull();

        await store.send('/resume');
        await settle();
        expect(lastText()).toMatch(/^1\. First prompt · /);

        await store.send('/resume 1');
        await settle();
        expect(texts()[0]).toBe('First prompt');
        expect(store.sessionId).not.toBeNull();

        await store.loadSessions();
        expect(store.sessions.map((s) => s.title)).toEqual(['First prompt']);
    });

    it('runs the implement-from-description command as a turn that edits the passage file', async () => {
        await openReady();
        const touched: string[][] = [];
        const events = api.aiEvents((event) => {
            if (event.type === 'activity') touched.push(event.touchedFiles);
        });
        expect(await store.send(implementFromDescriptionCommand('village-thomas-forest'))).toBe(true);
        await vi.waitFor(() => expect(store.status).toBe('ready'));
        await settle();
        events.close();
        expect(texts()).toEqual([
            '/implement-from-description village-thomas-forest',
            'Implemented village-thomas-forest from its description.',
        ]);
        expect(touched).toEqual([['data/chapters/village/thomas.passages/forest.ts'], []]);
        expect(store.credits).toBe(9);
    });

    it('stops a running turn', async () => {
        release();
        create({}, 10, 300);
        await settle();
        await openReady();
        await store.send('Summarize the story');
        await vi.waitFor(() => expect(store.working).toBe(true));

        await store.interrupt();
        await vi.waitFor(() => expect(store.status).toBe('ready'));
        await new Promise((r) => setTimeout(r, 700));
        expect(texts()).toEqual(['Summarize the story', 'Interrupted']);
        expect(store.credits).toBe(10);
    });

    it('keeps the draft and sets lastError when the server refuses the message', async () => {
        const refuse = (status: number, error: 'ai_busy' | 'ai_no_credits' | 'too_many_requests', message?: string) =>
            create({ sendAiMessage: () => Promise.reject(new ApiError(status, { error, message })) });

        release();
        refuse(409, 'ai_busy');
        await settle();
        await openReady();
        expect(await store.send('Hello')).toBe(false);
        expect(store.messages).toEqual([]);
        expect(store.draft).toBe('Hello');
        expect(store.lastError).toMatch(/still working/);
        expect(store.noCredits).toBe(false);

        release();
        refuse(429, 'too_many_requests', 'Too many messages to the agent, try again in a minute');
        await settle();
        await openReady();
        expect(await store.send('Hello')).toBe(false);
        expect(store.draft).toBe('Hello');
        expect(store.lastError).toMatch(/Too many messages/);
        expect(store.canSend).toBe(true);

        release();
        refuse(402, 'ai_no_credits');
        await settle();
        await openReady();
        expect(await store.send('Hello')).toBe(false);
        expect(store.lastError).toMatch(/no AI credits/);
        expect(store.noCredits).toBe(true);
        expect(store.canSend).toBe(false);
    });

    it('locks the input without credits and does not call the server', async () => {
        release();
        create({}, 0);
        await settle();
        const send = vi.spyOn(api, 'sendAiMessage');
        store.setOpen(true);
        await settle();
        expect(store.status).toBe('no_credits');
        expect(store.noCredits).toBe(true);
        expect(await store.send('Hello')).toBe(false);
        expect(send).not.toHaveBeenCalled();
    });

    it('inserts a mention in place of a trailing @ token, or appends it', () => {
        const focus = store.focusRequest;
        store.setDraft('see @pas');
        store.insertMention('passage', 'village-thomas-intro');
        expect(store.draft).toBe('see @passage:village-thomas-intro ');
        expect(store.focusRequest).toBe(focus + 1);

        store.setDraft('see @passage:xy');
        store.insertMention('passage', 'a-b-c');
        expect(store.draft).toBe('see @passage:a-b-c ');

        store.setDraft('see');
        store.insertMention('npc', 'herbalist');
        expect(store.draft).toBe('see @npc:herbalist ');

        store.setDraft('');
        store.insertMention('chapter', 'village');
        expect(store.draft).toBe('@chapter:village ');
    });

    it('clears a dismissed token after sending, so the next @ opens the dropdown', async () => {
        await openReady();
        store.setDraft('@');
        expect(store.suggest.open).toBe(true);
        store.suggest.dismiss();
        expect(store.suggest.open).toBe(false);
        await store.send();
        expect(store.suggest.dismissedToken).toBeNull();
        await vi.waitFor(() => expect(store.status).toBe('ready'));
        store.setDraft('@');
        expect(store.suggest.open).toBe(true);
    });

    it('awaits a passage click for a pending @ in a chapter, until inserted, dismissed or locked', async () => {
        await openReady();
        const awaiting = (draft: string) => {
            store.setDraft(draft);
            return store.suggest.awaitingPassage;
        };
        expect(awaiting('@')).toBe(false);
        const release = store.passages.attachChapter({ passages: [] });

        expect(awaiting('see @')).toBe(true);
        expect(awaiting('see @pa')).toBe(true);
        expect(awaiting('see @passage:vil')).toBe(true);
        expect(awaiting('see @ch')).toBe(false);
        expect(awaiting('see @npc:')).toBe(false);
        expect(awaiting('see')).toBe(false);

        store.setDraft('see @pass');
        store.insertMention('passage', 'village-thomas-intro');
        expect(store.suggest.awaitingPassage).toBe(false);

        store.setDraft('see @');
        expect(store.suggest.open).toBe(true);
        store.suggest.dismiss();
        expect(store.suggest.awaitingPassage).toBe(false);

        expect(awaiting('see @passage:')).toBe(true);
        store.applyEvent({ type: 'status', status: 'busy' });
        expect(store.suggest.awaitingPassage).toBe(false);
        release();
    });

    it('loads the project while active', () => {
        release();
        const start = vi.fn(() => () => {});
        store = new AiModule({ api, passages: store.passages, entities: { project: null, start } });
        release = store.start();
        expect(start).toHaveBeenCalledTimes(1);
    });
});
