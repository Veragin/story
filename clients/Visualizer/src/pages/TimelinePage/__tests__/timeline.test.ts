import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY_S, HOUR_S, TimeManager } from '@story/shared';
import type { TMockBackend } from '../../../app/mockBackend';
import { createMockModules } from '../../../test-utils/mockModules';
import type { ChapterModule } from '../../../modules/ChapterModule/ChapterModule';
import { ApiError } from '../../../core/http/ApiError';
import {
    click,
    createCanvas,
    drag,
    fire,
    installFrames,
    key,
    uninstallFrames,
} from '../../../canvas/__tests__/helpers';
import { TimelineView } from '../canvas/TimelineView';
import { STRIP_HEIGHT } from '../timelineTypes';
import { TimelineStore } from '../TimelineStore';
import type { TStoreUi } from '../../../shell/storeUi';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import {
    DEFAULT_PX_PER_SECOND,
    formatTime,
    parseRange,
    parseTime,
    snapStep,
    snapTime,
    timeToX,
    xToTime,
} from '../canvas/timeScale';
import { StoryEvents } from '../../../core/events/StoryEvents';
import { defined } from '../../../test-utils/narrow';

const VILLAGE_START = defined(parseTime('2.1. 8:00'));
const VILLAGE_END = defined(parseTime('5.1. 8:00'));

describe('timeScale', () => {
    it('maps time to x and back', () => {
        expect(timeToX(DAY_S, 0.01)).toBeCloseTo(864);
        expect(xToTime(864, 0.01)).toBeCloseTo(DAY_S);
        expect(xToTime(timeToX(123456, DEFAULT_PX_PER_SECOND), DEFAULT_PX_PER_SECOND)).toBeCloseTo(123456);
    });

    it('formats times the way the story files write them, and parses them back', () => {
        expect(VILLAGE_START).toBe(DAY_S + 8 * HOUR_S);
        expect(formatTime(VILLAGE_START)).toBe('2.1. 8:00');
        expect(parseTime(formatTime(VILLAGE_START + 22 * 60))).toBe(VILLAGE_START + 22 * 60);
        expect(parseTime('1.12 0:0')).toBe(parseTime(formatTime(defined(parseTime('1.12 0:0')))));
        // after the first year the year is written out
        const later = 400 * DAY_S + 5 * HOUR_S;
        expect(formatTime(later)).toMatch(/^\d+\.\d+\.1621 5:00$/);
        expect(parseTime(formatTime(later))).toBe(later);
        expect(parseTime({ code: 'Time.fromS(10)' })).toBeNull();
        expect(parseRange({ start: '2.1. 8:00', end: { code: 'x' } })).toBeNull();
    });

    it('snaps to a step that is a few pixels wide', () => {
        expect(snapStep(DEFAULT_PX_PER_SECOND)).toBe(HOUR_S);
        expect(snapTime(HOUR_S * 2.4, DEFAULT_PX_PER_SECOND)).toBe(HOUR_S * 2);
        expect(snapStep(1200 / (2 * 365 * DAY_S))).toBe(DAY_S);
    });
});

type TSetup = {
    api: TMockBackend;
    chapter: ChapterModule;
    events: StoryEvents;
    store: TimelineStore;
    ui: TStoreUi;
    openChapter: (chapterId: string) => void;
    release: () => void;
};

const setup = async (): Promise<TSetup> => {
    const { api, events, modules } = createMockModules();
    const ui = createTestStoreUi();
    const openChapter = vi.fn<(chapterId: string) => void>();
    const store = new TimelineStore({ modules, ui, openChapter });
    const release = store.start();
    await vi.waitFor(() => expect(store.status).toBe('ready'));
    return { api, chapter: modules.chapter, events, store, ui, openChapter, release };
};

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
    sessionStorage.clear();
});

describe('TimelineStore', () => {
    let s: TSetup;
    beforeEach(async () => {
        s = await setup();
    });
    afterEach(() => s.release());

    it('loads chapters, triggers and the layout', () => {
        expect(s.store.status).toBe('ready');
        expect(s.store.chapterIds).toEqual(['village', 'kingdom', 'wedding']);
        expect(s.store.chapterRange('village')).toEqual({ start: VILLAGE_START, end: VILLAGE_END });
        expect(s.store.triggerTime('nobleHouseRobbery')).toBe(parseTime('1.12 0:0'));
        expect(s.store.connections).toEqual([{ from: 'kingdom', to: 'village' }]);
        // no saved layout: default rows in project order
        expect(s.store.chapterY('kingdom')).toBe(70);
    });

    it('maps time to x with the current scale', () => {
        s.store.uiState.setPps(0.01);
        expect(s.store.uiState.timeToX(VILLAGE_START)).toBeCloseTo(VILLAGE_START * 0.01);
        expect(s.store.uiState.xToTime(s.store.uiState.timeToX(VILLAGE_END))).toBeCloseTo(VILLAGE_END);
    });

    it('saves a moved time range through the chapter update, with the version', async () => {
        const before = await s.chapter.getChapter('village');
        const update = vi.spyOn(s.chapter, 'updateChapter');
        await s.store.edits.commitChapter('village', {
            start: VILLAGE_START + 2 * HOUR_S,
            end: VILLAGE_END + 2 * HOUR_S,
        });
        expect(update).toHaveBeenCalledWith('village', {
            version: before.version,
            timeRange: { start: '2.1. 10:00', end: '5.1. 10:00' },
        });
        const after = await s.chapter.getChapter('village');
        expect(after.timeRange).toEqual({ start: '2.1. 10:00', end: '5.1. 10:00' });
        expect(s.store.chapters.get('village')?.version).toBe(after.version);
    });

    it('saves a y-move in the timeline layout only', async () => {
        const update = vi.spyOn(s.chapter, 'updateChapter');
        await s.store.edits.commitChapter('village', { start: VILLAGE_START, end: VILLAGE_END, y: 123 });
        expect(update).not.toHaveBeenCalled();
        const layout = await s.chapter.getTimelineLayout();
        expect(layout.chapters.village).toEqual({ y: 123 });
        expect(s.store.layout?.version).toBe(layout.version);
        expect(s.store.chapterY('village')).toBe(123);
        // a second move uses the new version
        await s.store.edits.commitChapter('kingdom', { y: 300 });
        expect((await s.chapter.getTimelineLayout()).chapters).toEqual({ village: { y: 123 }, kingdom: { y: 300 } });
    });

    it('re-applies a y-move onto a layout that changed on disk', async () => {
        await s.chapter.saveTimelineLayout({ version: '', chapters: { wedding: { y: 5 } }, triggers: {} });
        await s.store.edits.commitChapter('village', { y: 40 });
        expect((await s.chapter.getTimelineLayout()).chapters).toEqual({ wedding: { y: 5 }, village: { y: 40 } });
    });

    it('keeps both of two y-moves made while a layout save is in flight', async () => {
        await Promise.all([
            s.store.edits.commitChapter('village', { y: 40 }),
            s.store.edits.commitChapter('kingdom', { y: 300 }),
        ]);
        await vi.waitFor(async () =>
            expect((await s.chapter.getTimelineLayout()).chapters).toEqual({
                village: { y: 40 },
                kingdom: { y: 300 },
            })
        );
        expect(s.store.chapterY('village')).toBe(40);
        expect(s.store.chapterY('kingdom')).toBe(300);
    });

    it('rolls a failed layout save back and tells the user', async () => {
        vi.spyOn(s.chapter, 'saveTimelineLayout').mockRejectedValueOnce(new ApiError(500, { error: 'internal' }));
        await s.store.edits.commitChapter('village', { y: 40 });
        expect(s.ui.notify).toHaveBeenCalledWith(expect.stringContaining('saving failed'), 'error');
        await vi.waitFor(() => expect(s.store.chapterY('village')).toBe(0));
        await s.store.edits.commitChapter('village', { y: 50 });
        expect((await s.chapter.getTimelineLayout()).chapters).toEqual({ village: { y: 50 } });
    });

    it('on a stale chapter save takes the file version and tells the user', async () => {
        await s.chapter.updateChapter('village', {
            version: (await s.chapter.getChapter('village')).version,
            title: 'Changed elsewhere',
        });
        await s.store.edits.commitChapter('village', { start: VILLAGE_START + HOUR_S, end: VILLAGE_END + HOUR_S });
        expect(s.ui.notify).toHaveBeenCalledWith(expect.stringContaining('changed on disk'), 'warning');
        expect(s.store.chapters.get('village')?.title).toBe('Changed elsewhere');
        expect(s.store.chapterRange('village')).toEqual({ start: VILLAGE_START, end: VILLAGE_END });
    });

    it('moves a trigger in time', async () => {
        await s.store.edits.commitTrigger('nobleHouseRobbery', 3 * DAY_S);
        expect((await s.chapter.getTrigger('nobleHouseRobbery')).time).toBe('4.1. 0:00');
    });

    it('on a stale trigger move takes the file version and tells the user', async () => {
        const trigger = await s.chapter.getTrigger('nobleHouseRobbery');
        await s.chapter.updateTrigger('nobleHouseRobbery', { version: trigger.version, name: 'Changed elsewhere' });
        await s.store.edits.commitTrigger('nobleHouseRobbery', 3 * DAY_S);
        expect(s.ui.notify).toHaveBeenCalledWith(expect.stringContaining('changed on disk'), 'warning');
        expect(s.store.triggers.get('nobleHouseRobbery')?.name).toBe('Changed elsewhere');
        expect(s.store.triggerTime('nobleHouseRobbery')).toBe(parseTime('1.12 0:0'));
    });

    it('on a stale delete takes the file version of the chapter or trigger and deletes nothing', async () => {
        const chapter = await s.chapter.getChapter('wedding');
        await s.chapter.updateChapter('wedding', { version: chapter.version, title: 'Changed elsewhere' });
        s.store.uiState.select({ kind: 'chapter', id: 'wedding' });
        expect(await s.store.deleteSelected()).toBe(false);
        expect(s.store.chapters.get('wedding')?.title).toBe('Changed elsewhere');
        await expect(s.chapter.getChapter('wedding')).resolves.toBeTruthy();

        const trigger = await s.chapter.getTrigger('nobleHouseRobbery');
        await s.chapter.updateTrigger('nobleHouseRobbery', { version: trigger.version, name: 'Changed elsewhere' });
        s.store.uiState.select({ kind: 'trigger', id: 'nobleHouseRobbery' });
        expect(await s.store.deleteSelected()).toBe(false);
        expect(s.store.triggers.get('nobleHouseRobbery')?.name).toBe('Changed elsewhere');
        await expect(s.chapter.getTrigger('nobleHouseRobbery')).resolves.toBeTruthy();

        expect(s.ui.notify).toHaveBeenCalledTimes(2);
        expect(s.ui.notify).toHaveBeenCalledWith(expect.stringContaining('nothing was deleted'), 'warning');
    });

    it('delete asks first, and does nothing when cancelled', async () => {
        s.store.uiState.select({ kind: 'chapter', id: 'wedding' });
        vi.mocked(s.ui.confirm).mockResolvedValueOnce(false);
        expect(await s.store.deleteSelected()).toBe(false);
        expect(s.ui.confirm).toHaveBeenCalledWith(expect.objectContaining({ danger: true }));
        await expect(s.chapter.getChapter('wedding')).resolves.toBeTruthy();

        expect(await s.store.deleteSelected()).toBe(true);
        await expect(s.chapter.getChapter('wedding')).rejects.toBeInstanceOf(ApiError);
        expect(s.store.chapters.has('wedding')).toBe(false);
        expect(s.store.uiState.selected).toBeNull();
    });

    it('delete shows the references on 409 referenced', async () => {
        const references = [
            { file: 'data/chapters/kingdom/annie.passages/x.ts', line: 3, passageId: 'kingdom-annie-x' },
        ];
        vi.spyOn(s.chapter, 'deleteChapter').mockRejectedValueOnce(
            new ApiError(409, { error: 'referenced', references })
        );
        s.store.uiState.select({ kind: 'chapter', id: 'village' });
        expect(await s.store.deleteSelected()).toBe(false);
        expect(s.ui.showReferences).toHaveBeenCalledWith({ title: expect.any(String), references });
        expect(s.store.chapters.has('village')).toBe(true);
    });

    it('deletes a trigger, and its chapter can be deleted right after (new chapter version)', async () => {
        s.store.uiState.select({ kind: 'trigger', id: 'nobleHouseRobbery' });
        expect(await s.store.deleteSelected()).toBe(true);
        expect(s.store.triggers.has('nobleHouseRobbery')).toBe(false);
        expect(s.store.chapters.get('village')?.version).toBe((await s.chapter.getChapter('village')).version);

        await s.store.createChapter({ chapterId: 'harbor', location: 'village', start: 10 * DAY_S });
        await s.store.createTrigger({ chapterId: 'harbor', triggerId: 'storm', time: 10 * DAY_S });
        s.store.uiState.select({ kind: 'trigger', id: 'storm' });
        expect(await s.store.deleteSelected()).toBe(true);
        s.store.uiState.select({ kind: 'chapter', id: 'harbor' });
        expect(await s.store.deleteSelected()).toBe(true);
        expect(s.ui.notify).not.toHaveBeenCalled();
    });

    it('refetches only the changed resource on a live event', async () => {
        const getChapter = vi.spyOn(s.chapter, 'getChapter');
        s.api.simulateExternalChange('chapter', 'kingdom');
        await flush();
        await flush();
        expect(getChapter).toHaveBeenCalledTimes(1);
        expect(getChapter).toHaveBeenCalledWith('kingdom');
        expect(s.store.chapters.get('kingdom')?.version).toBe((await s.chapter.getChapter('kingdom')).version);
    });

    it('ignores the echo of its own saves', async () => {
        const getChapter = vi.spyOn(s.chapter, 'getChapter');
        await s.store.edits.commitChapter('village', { start: VILLAGE_START + HOUR_S, end: VILLAGE_END + HOUR_S });
        await flush();
        expect(getChapter).not.toHaveBeenCalled();
    });

    it('picks up a chapter created elsewhere', async () => {
        await s.chapter.createChapter({
            chapterId: 'harbor',
            title: 'Harbor',
            location: 'village',
            timeRange: { start: '6.1. 8:00', end: '7.1. 8:00' },
        });
        // the mock marks its own writes as saved, so dispatch the event as the server would for a hand edit
        s.events.dispatch({ kind: 'chapter', id: 'harbor', version: 'external', op: 'created' });
        await vi.waitFor(() => expect(s.store.chapters.has('harbor')).toBe(true));
        expect(s.store.chapterIds).toContain('harbor');
    });

    it('filters chapters by character', () => {
        s.store.uiState.setCharacter('annie');
        expect(s.store.isChapterVisible('kingdom')).toBe(true);
        expect(s.store.isChapterVisible('village')).toBe(false);
        s.store.uiState.setCharacter(null);
        expect(s.store.isChapterVisible('village')).toBe(true);
    });

    it('creates a chapter and a trigger from "Add"', async () => {
        await s.store.createChapter({ chapterId: 'harbor', location: 'village', start: 10 * DAY_S });
        expect((await s.chapter.getChapter('harbor')).timeRange).toEqual({ start: '11.1. 0:00', end: '12.1. 0:00' });
        expect(s.store.uiState.selected).toEqual({ kind: 'chapter', id: 'harbor' });
        await s.store.createTrigger({ chapterId: 'harbor', triggerId: 'storm', time: 10 * DAY_S + HOUR_S });
        expect((await s.chapter.getTrigger('storm')).time).toBe('11.1. 1:00');
        expect(s.store.triggers.has('storm')).toBe(true);
    });
});

describe('TimelineView', () => {
    let s: TSetup;
    let canvas: HTMLCanvasElement;
    let view: TimelineView;

    beforeEach(async () => {
        installFrames();
        s = await setup();
        canvas = createCanvas(1000, 600);
        view = new TimelineView(canvas, s.store, { timeManager: new TimeManager() });
    });

    afterEach(() => {
        view.destroy();
        canvas.remove();
        s.release();
        uninstallFrames();
    });

    const screenRect = (kind: 'chapter' | 'trigger', id: string) => {
        const b = defined(view.shapeOf(kind, id)).getBounds();
        const p = view.camera.worldToScreen(b);
        return { x: p.x, y: p.y, width: b.width, height: b.height };
    };

    it('places chapter boxes by time range and layout y', () => {
        const village = defined(view.shapeOf('chapter', 'village')).getBounds();
        expect(village.x).toBeCloseTo(s.store.uiState.timeToX(VILLAGE_START));
        expect(village.width).toBeCloseTo(
            s.store.uiState.timeToX(VILLAGE_END) - s.store.uiState.timeToX(VILLAGE_START)
        );
        expect(defined(view.shapeOf('chapter', 'kingdom')).getBounds().y).toBe(70);
    });

    const dragHolding = (code: string, letter: string, from: [number, number], to: [number, number]) => {
        key('keydown', code, letter);
        drag(canvas, from, to);
        key('keyup', code, letter);
    };

    it('a plain drag of the selected chapter moves nothing', async () => {
        const update = vi.spyOn(s.chapter, 'updateChapter');
        const r = screenRect('chapter', 'village');
        const at: [number, number] = [r.x + 40, r.y + 20];
        click(canvas, ...at);
        drag(canvas, at, [at[0] + 100, at[1] + 100]);
        await flush();
        expect(update).not.toHaveBeenCalled();
        expect((await s.chapter.getTimelineLayout()).chapters.village).toBeUndefined();
        expect(screenRect('chapter', 'village')).toEqual(r);
    });

    it('dragging the selected chapter with Shift moves it freely', async () => {
        const r = screenRect('chapter', 'village');
        const at: [number, number] = [r.x + 40, r.y + 20];
        click(canvas, ...at);
        drag(canvas, at, [at[0] + 14 * HOUR_S * s.store.uiState.pps, at[1] + 200], 4, { shiftKey: true });
        await vi.waitFor(async () =>
            expect((await s.chapter.getChapter('village')).timeRange).toEqual({
                start: '2.1. 22:00',
                end: '5.1. 22:00',
            })
        );
        await vi.waitFor(async () =>
            expect((await s.chapter.getTimelineLayout()).chapters.village).toEqual({ y: 200 })
        );
    });

    it('dragging the selected chapter with X saves only the shifted time range', async () => {
        const r = screenRect('chapter', 'village');
        const at: [number, number] = [r.x + 40, r.y + 20];
        click(canvas, ...at);
        expect(s.store.uiState.selected).toEqual({ kind: 'chapter', id: 'village' });
        const dx = 14 * HOUR_S * s.store.uiState.pps;
        dragHolding('KeyX', 'x', at, [at[0] + dx, at[1] + 200]);
        await vi.waitFor(async () =>
            expect((await s.chapter.getChapter('village')).timeRange).toEqual({
                start: '2.1. 22:00',
                end: '5.1. 22:00',
            })
        );
        expect((await s.chapter.getTimelineLayout()).chapters.village).toBeUndefined();
    });

    it('dragging the right edge resizes, a drag with Y saves only y', async () => {
        const r = screenRect('chapter', 'village');
        click(canvas, r.x + 40, r.y + 20);
        const right: [number, number] = [r.x + r.width, r.y + 20];
        drag(canvas, right, [right[0] + 7 * HOUR_S * s.store.uiState.pps, right[1]]);
        await vi.waitFor(async () =>
            expect((await s.chapter.getChapter('village')).timeRange).toEqual({ start: '2.1. 8:00', end: '5.1. 15:00' })
        );

        const r2 = screenRect('chapter', 'village');
        dragHolding('KeyZ', 'y', [r2.x + 40, r2.y + 20], [r2.x + 140, r2.y + 220]);
        await vi.waitFor(async () =>
            expect((await s.chapter.getTimelineLayout()).chapters.village).toEqual({ y: 200 })
        );
        expect((await s.chapter.getChapter('village')).timeRange).toEqual({ start: '2.1. 8:00', end: '5.1. 15:00' });
    });

    it('dragging an unselected chapter pans instead of saving', async () => {
        const update = vi.spyOn(s.chapter, 'updateChapter');
        const r = screenRect('chapter', 'village');
        const x0 = view.camera.x;
        drag(canvas, [r.x + 40, r.y + 20], [r.x + 140, r.y + 20]);
        await flush();
        expect(view.camera.x).toBeCloseTo(x0 - 100);
        expect(update).not.toHaveBeenCalled();
    });

    it('dragging on the strip pans in time only', () => {
        const { x, y } = view.camera;
        const stripY = 600 - STRIP_HEIGHT / 2;
        drag(canvas, [500, stripY], [400, stripY + 30]);
        expect(view.camera.x).toBeCloseTo(x + 100);
        expect(view.camera.y).toBe(y);
    });

    it('the wheel zooms time around the cursor', () => {
        const sx = 300;
        const t = s.store.uiState.xToTime(view.camera.x + sx);
        fire(canvas, 'pointermove', sx, 200, { buttons: 0 });
        canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: sx, clientY: 200, cancelable: true }));
        expect(s.store.uiState.pps).toBeGreaterThan(DEFAULT_PX_PER_SECOND);
        expect(s.store.uiState.xToTime(view.camera.x + sx)).toBeCloseTo(t, 0);
        // shapes follow the new scale
        expect(defined(view.shapeOf('chapter', 'village')).getBounds().x).toBeCloseTo(
            s.store.uiState.timeToX(VILLAGE_START)
        );
    });

    it('selects and drags a trigger along the strip, double-click opens chapters', async () => {
        // bring the trigger into view
        view.camera.set({ x: s.store.uiState.timeToX(defined(s.store.triggerTime('nobleHouseRobbery'))) - 500 });
        const trigger = defined(view.shapeOf('trigger', 'nobleHouseRobbery'));
        const p = view.camera.worldToScreen(trigger.getOrigin());
        click(canvas, p.x, p.y);
        expect(s.store.uiState.selected).toEqual({ kind: 'trigger', id: 'nobleHouseRobbery' });
        drag(canvas, [p.x, p.y], [p.x + DAY_S * s.store.uiState.pps, p.y - 50]);
        await vi.waitFor(async () => expect((await s.chapter.getTrigger('nobleHouseRobbery')).time).toBe('2.12. 0:00'));

        view.camera.set({ x: s.store.uiState.timeToX(VILLAGE_START) - 100 });
        const r = screenRect('chapter', 'wedding');
        fire(canvas, 'dblclick', r.x + 10, r.y + 10);
        expect(s.openChapter).toHaveBeenCalledWith('wedding');
    });

    it('hides triggers and filtered chapters, and follows live changes', async () => {
        s.store.uiState.toggleTriggers();
        expect(defined(view.shapeOf('trigger', 'nobleHouseRobbery')).visible).toBe(false);
        s.store.uiState.setCharacter('annie');
        expect(defined(view.shapeOf('chapter', 'village')).visible).toBe(false);
        expect(defined(view.shapeOf('chapter', 'kingdom')).visible).toBe(true);

        const chapter = await s.chapter.getChapter('wedding');
        await s.chapter.updateChapter('wedding', {
            version: chapter.version,
            timeRange: { start: '10.1. 8:00', end: '11.1. 8:00' },
        });
        s.events.dispatch({ kind: 'chapter', id: 'wedding', version: 'external', op: 'updated' });
        await vi.waitFor(() =>
            expect(defined(view.shapeOf('chapter', 'wedding')).getBounds().x).toBeCloseTo(
                s.store.uiState.timeToX(defined(parseTime('10.1. 8:00')))
            )
        );
    });
});
