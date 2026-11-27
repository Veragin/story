import '@story/shared';
import { observable } from 'mobx';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, type TMockBackend } from '../../../app/mockBackend';
import { mockChapterModule, mockProjectReads, settle } from '../../../test-utils/mockModules';
import { PassageIndex } from '../PassageIndex';
import { StoryEvents } from '../../../core/events/StoryEvents';

describe('PassageIndex', () => {
    let api: TMockBackend;
    let events: StoryEvents;
    let index: PassageIndex;
    let stop: () => void;

    const ids = () => index.passages.map((p) => p.id);

    beforeEach(async () => {
        events = new StoryEvents({ createEventSource: null });
        api = createMockBackend({ events });
        const project = await api.apis.story.getProject({});
        index = new PassageIndex({
            story: mockProjectReads(api),
            chapters: mockChapterModule(api, events),
            events,
            entities: { project },
        });
        stop = index.start();
    });

    it("uses the attached chapter's passages without calling the api", async () => {
        const { passages } = await api.apis.chapter.listChapterPassages({ chapterId: 'village' });
        const chapter = observable({ passages }, { passages: observable.ref });
        const list = vi.spyOn(api.apis.chapter, 'listChapterPassages');

        const release = index.attachChapter(chapter);
        index.load();
        expect(index.inChapter).toBe(true);
        expect(index.loading).toBe(false);
        expect(ids()).toEqual(['village-thomas-intro', 'village-thomas-forest', 'village-thomas-cool']);
        expect(index.passages[0]).toMatchObject({ chapterId: 'village', title: expect.any(String) });

        chapter.passages = passages.slice(1);
        expect(ids()).toEqual(['village-thomas-forest', 'village-thomas-cool']);
        expect(list).not.toHaveBeenCalled();

        release();
        expect(index.inChapter).toBe(false);
        expect(index.passages).toEqual([]);
    });

    it('lazy-loads the passages of every chapter once, after a release', async () => {
        const release = index.attachChapter({ passages: [] });
        release();
        const list = vi.spyOn(api.apis.chapter, 'listChapterPassages');
        expect(list).not.toHaveBeenCalled();

        index.load();
        expect(index.loading).toBe(true);
        await settle();
        expect(index.loading).toBe(false);
        expect(ids()).toEqual(
            expect.arrayContaining(['village-thomas-intro', 'kingdom-annie-intro', 'kingdom-annie-palace'])
        );
        const calls = list.mock.calls.length;
        expect(calls).toBeGreaterThan(1);

        index.load();
        await settle();
        expect(list).toHaveBeenCalledTimes(calls);
    });

    it('refetches after a passage change event', async () => {
        index.load();
        await settle();
        const list = vi.spyOn(api.apis.chapter, 'listChapterPassages');
        index.load();
        expect(list).not.toHaveBeenCalled();

        events.dispatch({ kind: 'passage', id: 'village-thomas-intro', version: null, chapterId: 'village' });
        index.load();
        await settle();
        expect(list).toHaveBeenCalled();
    });

    it('stops listening when released and refetches on the next load', async () => {
        index.load();
        await settle();
        stop();
        const list = vi.spyOn(api.apis.chapter, 'listChapterPassages');
        events.dispatch({ kind: 'passage', id: 'village-thomas-intro', version: null, chapterId: 'village' });
        index.load();
        await settle();
        expect(list).toHaveBeenCalled();
    });

    it('refetches after an own write, whose echo is dropped', async () => {
        index.load();
        await settle();
        await api.apis.chapter.createPassage(
            { chapterId: 'village' },
            { characterId: 'thomas', localId: 'river', type: 'screen', title: 'River' }
        );
        await settle();
        index.load();
        await settle();
        expect(index.passages.find((p) => p.id === 'village-thomas-river')?.title).toBe('River');
    });

    it('shows the id for a title that is code', async () => {
        const [first] = (await api.apis.chapter.listChapterPassages({ chapterId: 'village' })).passages;
        if (!('title' in first)) throw new Error('expected a titled passage');
        index.attachChapter({ passages: [{ ...first, title: { code: 'x()' } }] });
        expect(index.passages[0].title).toBe(first.passageId);
    });
});
