import '@story/shared';
import { describe, expect, it } from 'vitest';
import type { TChangeEvent } from '@story/protocol';
import { createMockModules, settle } from '../../../test-utils/mockModules';

const failureOf = async (write: () => Promise<unknown>): Promise<unknown> => {
    try {
        await write();
    } catch (e) {
        return e;
    }
    throw new Error('the write did not fail');
};

describe('ChapterModule', () => {
    it('reads the stale payload of each resource through its guard', async () => {
        const { chapter } = createMockModules().modules;
        const staleChapter = await failureOf(() => chapter.updateChapter('village', { version: 'old' }));
        expect(chapter.staleChapter(staleChapter)?.current?.chapterId).toBe('village');
        expect(chapter.staleTrigger(staleChapter)).toBeNull();

        const stalePassage = await failureOf(() => chapter.updatePassage('village-thomas-intro', { version: 'old' }));
        expect(chapter.stalePassage(stalePassage)?.current?.passageId).toBe('village-thomas-intro');

        const staleTrigger = await failureOf(() => chapter.updateTrigger('nobleHouseRobbery', { version: 'old' }));
        expect(chapter.staleTrigger(staleTrigger)?.current?.triggerId).toBe('nobleHouseRobbery');

        expect(chapter.staleChapter(new Error('offline'))).toBeNull();
    });

    it('adds a character with its start passage and deletes a passage by version', async () => {
        const { chapter } = createMockModules().modules;
        const wedding = await chapter.addCharacter('wedding', 'thomas', 'start');
        expect(wedding.characters).toEqual([
            { characterId: 'thomas', passageCount: 1, passageIds: ['wedding-thomas-start'] },
        ]);
        const start = await chapter.getPassage('wedding-thomas-start');
        await expect(chapter.deletePassage(start.passageId, 'old')).rejects.toMatchObject({ isStale: true });
        await chapter.deletePassage(start.passageId, start.version);
        expect((await chapter.listPassages('wedding')).passages).toEqual([]);
    });

    it('creates a missing layout with version "" and watches its events', async () => {
        const { api, modules } = createMockModules();
        const { chapter } = modules;
        const seen: TChangeEvent[] = [];
        const release = chapter.watch({ kind: 'layout', id: 'chapters/village' }, (e) => seen.push(e));

        expect((await chapter.getChapterLayout('village')).version).toBe('');
        const saved = await chapter.saveChapterLayout('village', { version: '', passages: {} });
        expect(saved.version).not.toBe('');
        api.simulateExternalChange('layout', 'chapters/village');
        api.simulateExternalChange('layout', 'timeline');
        await settle();
        expect(seen).toMatchObject([{ kind: 'layout', id: 'chapters/village' }]);

        release();
        api.simulateExternalChange('layout', 'chapters/village');
        await settle();
        expect(seen).toHaveLength(1);
    });
});
