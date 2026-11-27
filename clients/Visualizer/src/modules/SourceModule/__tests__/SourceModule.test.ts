import '@story/shared';
import { describe, expect, it, vi } from 'vitest';
import type { TChangeEvent } from '@story/protocol';
import { createMockModules, settle } from '../../../test-utils/mockModules';

describe('SourceModule', () => {
    it('reads a passage file and saves its whole text with the version', async () => {
        const { modules } = createMockModules();
        const loaded = await modules.source.get('passage', 'village-thomas-intro');
        expect(loaded.file).toBe('data/chapters/village/thomas.passages/intro.ts');
        const saved = await modules.source.save('passage', 'village-thomas-intro', loaded.version, 'mine');
        expect(saved).toMatchObject({ file: loaded.file, text: 'mine' });
        await expect(modules.source.save('passage', 'village-thomas-intro', loaded.version, 'x')).rejects.toMatchObject(
            { isStale: true }
        );
    });

    it('sends the echo of its own save to the watchers, which the forms reload from', async () => {
        const { modules, events } = createMockModules();
        const seen: TChangeEvent[] = [];
        events.subscribe('*', (e) => seen.push(e));
        const onChange = vi.fn();
        const release = modules.source.watch('chapter', 'village', onChange);
        const chapter = await modules.source.get('chapter', 'village');
        await modules.source.save('chapter', 'village', chapter.version, 'export {};');
        await settle();
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(seen).toMatchObject([{ kind: 'chapter', id: 'village', chapterId: 'village' }]);

        release();
        const again = await modules.source.get('chapter', 'village');
        await modules.source.save('chapter', 'village', again.version, 'export {};\n');
        await settle();
        expect(onChange).toHaveBeenCalledTimes(1);
    });
});
