import '@story/shared';
import { describe, expect, it } from 'vitest';
import { createMockBackend } from '../mockBackend';
import { isStaleError } from '../../core/http/staleConflict';
import { isChapterDto, isChapterLayoutDto, isMapDto, isPassageDto, isTriggerDto } from '../../domain/dtoGuards';

const staleError = async (write: () => Promise<unknown>): Promise<unknown> => {
    try {
        await write();
    } catch (e) {
        return e;
    }
    throw new Error('the write did not fail');
};

describe('DTO guards', () => {
    it('accept the current state of every stale write', async () => {
        const api = createMockBackend();
        const chapter = await staleError(() =>
            api.apis.chapter.updateChapter({ chapterId: 'village' }, { version: 'old' })
        );
        const passage = await staleError(() =>
            api.apis.chapter.updatePassage({ passageId: 'village-thomas-intro' }, { version: 'old' })
        );
        const trigger = await staleError(() =>
            api.apis.chapter.updateTrigger({ triggerId: 'nobleHouseRobbery' }, { version: 'old' })
        );
        await api.apis.chapter.updateChapterLayout({ chapterId: 'village' }, { version: '', passages: {} });
        const layout = await staleError(() =>
            api.apis.chapter.updateChapterLayout({ chapterId: 'village' }, { version: 'old', passages: {} })
        );
        const onDisk = await api.apis.map.getMap({ mapId: 'global' });
        const map = await staleError(() => api.apis.map.updateMap({ mapId: 'global' }, { ...onDisk, version: 'old' }));

        expect(isStaleError(chapter, isChapterDto) && chapter.current?.chapterId).toBe('village');
        expect(isStaleError(passage, isPassageDto) && passage.current?.passageId).toBe('village-thomas-intro');
        expect(isStaleError(trigger, isTriggerDto) && trigger.current?.triggerId).toBe('nobleHouseRobbery');
        expect(isStaleError(layout, isChapterLayoutDto) && layout.current?.chapterId).toBe('village');
        expect(isStaleError(map, isMapDto) && map.current?.mapId).toBe('global');
    });

    it('tell a chapter from a trigger', async () => {
        const api = createMockBackend();
        const chapter = await api.apis.chapter.getChapter({ chapterId: 'village' });
        const trigger = await api.apis.chapter.getTrigger({ triggerId: 'nobleHouseRobbery' });
        expect([isChapterDto(chapter), isTriggerDto(chapter)]).toEqual([true, false]);
        expect([isChapterDto(trigger), isTriggerDto(trigger)]).toEqual([false, true]);
        expect(isPassageDto(chapter)).toBe(false);
        expect(isMapDto(null)).toBe(false);
    });
});
