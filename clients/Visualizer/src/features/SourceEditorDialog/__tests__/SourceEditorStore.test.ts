import { describe, expect, it, vi } from 'vitest';
import type { TSourceOwner } from '@story/protocol';
import { ApiError } from '../../../core/http/ApiError';
import { createMockModules, settle } from '../../../test-utils/mockModules';
import { SourceEditorStore } from '../SourceEditorStore';
import { defined } from '../../../test-utils/narrow';

const INTRO: { owner: TSourceOwner; id: string } = { owner: 'passage', id: 'village-thomas-intro' };

const setup = async () => {
    const { api, modules } = createMockModules();
    const store = new SourceEditorStore({ ...INTRO, modules });
    const release = store.start();
    await settle();
    return { source: api.apis.source, store, release };
};

describe('SourceEditorStore', () => {
    it('loads the file and saves the whole text with its version', async () => {
        const { source, store, release } = await setup();
        expect(store.base?.file).toBe('data/chapters/village/thomas.passages/intro.ts');
        expect(store.dirty).toBe(false);
        store.setText(store.text + '\n// edited\n');
        expect(store.dirty).toBe(true);
        expect(await store.save()).toBe(true);
        expect(store.dirty).toBe(false);
        expect((await source.getSource(INTRO)).text).toContain('// edited');
        release();
    });

    it('keeps the text and shows the diagnostics of a 422', async () => {
        const { source, store, release } = await setup();
        const diagnostics = [
            { file: defined(store.base).file, line: 2, column: 5, message: 'bad', code: 2322 },
            { file: 'data/register.ts', line: 1, column: 1, message: 'broken elsewhere' },
        ];
        vi.spyOn(source, 'updateSource').mockRejectedValueOnce(new ApiError(422, { error: 'invalid', diagnostics }));
        store.setText('broken');
        expect(await store.save()).toBe(false);
        expect(store.text).toBe('broken');
        expect(store.fileDiagnostics).toHaveLength(1);
        expect(store.otherDiagnostics).toHaveLength(1);
        release();
    });

    it('turns 409 stale into Reload / Keep mine', async () => {
        const { source, store, release } = await setup();
        const first = defined(store.base);
        await source.updateSource(INTRO, { version: first.version, text: 'theirs' });
        store.setText('mine');
        await settle();
        expect(store.stale?.current?.text).toBe('theirs');
        await store.keepMine();
        expect(store.stale).toBeNull();
        expect((await source.getSource(INTRO)).text).toBe('mine');

        await source.updateSource(INTRO, { version: defined(store.base).version, text: 'again' });
        store.setText('mine 2');
        await settle();
        store.reload();
        expect(store.text).toBe('again');
        expect(store.dirty).toBe(false);
        release();
    });

    it('replaces a clean text when the file changes on disk', async () => {
        const { source, store, release } = await setup();
        await source.updateSource(INTRO, { version: defined(store.base).version, text: 'new' });
        await settle();
        expect(store.text).toBe('new');
        expect(store.stale).toBeNull();
        release();
    });
});
