import '@story/shared';
import { describe, expect, it } from 'vitest';
import { createMockApi } from '../mockApi';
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
        const api = createMockApi();
        const chapter = await staleError(() => api.updateChapter('village', { version: 'old' }));
        const passage = await staleError(() => api.updatePassage('village-thomas-intro', { version: 'old' }));
        const trigger = await staleError(() => api.updateTrigger('nobleHouseRobbery', { version: 'old' }));
        await api.updateChapterLayout('village', { version: '', passages: {} });
        const layout = await staleError(() => api.updateChapterLayout('village', { version: 'old', passages: {} }));
        const onDisk = await api.apis.map.getMap({ mapId: 'global' });
        const map = await staleError(() => api.apis.map.updateMap({ mapId: 'global' }, { ...onDisk, version: 'old' }));

        expect(isStaleError(chapter, isChapterDto) && chapter.current?.chapterId).toBe('village');
        expect(isStaleError(passage, isPassageDto) && passage.current?.passageId).toBe('village-thomas-intro');
        expect(isStaleError(trigger, isTriggerDto) && trigger.current?.triggerId).toBe('nobleHouseRobbery');
        expect(isStaleError(layout, isChapterLayoutDto) && layout.current?.chapterId).toBe('village');
        expect(isStaleError(map, isMapDto) && map.current?.mapId).toBe('global');
    });

    it('tell a chapter from a trigger', async () => {
        const api = createMockApi();
        const chapter = await api.getChapter('village');
        const trigger = await api.getTrigger('nobleHouseRobbery');
        expect([isChapterDto(chapter), isTriggerDto(chapter)]).toEqual([true, false]);
        expect([isChapterDto(trigger), isTriggerDto(trigger)]).toEqual([false, true]);
        expect(isPassageDto(chapter)).toBe(false);
        expect(isMapDto(null)).toBe(false);
    });
});
