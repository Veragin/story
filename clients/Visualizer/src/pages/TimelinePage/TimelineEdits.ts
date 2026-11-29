import { makeAutoObservable, runInAction } from 'mobx';
import type { TUpdateTriggerBody, TVersion } from '@story/protocol';
import type { ChapterModule } from '../../modules/ChapterModule/ChapterModule';
import { AutoSaver, type TStaleResolution } from '../../core/AutoSaver';
import { errorMessage } from '../../core/http/errorMessage';
import { isStaleError } from '../../core/http/staleConflict';
import { formatTime } from './canvas/timeScale';
import { withChapterYs } from './timelineLayout';
import {
    LAYOUT_STALE_RETRIES,
    type ITimelineEditsHost,
    type TTimelineItemKind,
    type TTimelineUi,
} from './timelineTypes';

type TTimelineEditsOptions = {
    host: ITimelineEditsHost;
    chapterModule: ChapterModule;
    ui: Pick<TTimelineUi, 'notify'>;
};

type TChapterEdit = { start?: number; end?: number; y?: number };

export class TimelineEdits {
    private readonly host: ITimelineEditsHost;
    private readonly chapterModule: ChapterModule;
    private readonly ui: TTimelineEditsOptions['ui'];
    private readonly queues = new Map<string, Promise<unknown>>();
    // one file for all chapters: these y's are re-applied onto a fresh file on stale
    private readonly pendingY = new Map<string, number>();
    private readonly layoutSaver: AutoSaver;

    constructor({ host, chapterModule, ui }: TTimelineEditsOptions) {
        this.host = host;
        this.chapterModule = chapterModule;
        this.ui = ui;
        this.layoutSaver = new AutoSaver({
            delayMs: 0,
            maxStaleRetries: LAYOUT_STALE_RETRIES,
            save: () => this.saveLayout(),
            onStale: (e) => this.rebaseLayout(e),
            onError: (e) => this.rejectLayout(e),
        });
        makeAutoObservable<TimelineEdits, 'host' | 'chapterModule' | 'ui' | 'queues' | 'pendingY' | 'layoutSaver'>(
            this,
            { host: false, chapterModule: false, ui: false, queues: false, pendingY: false, layoutSaver: false },
            { autoBind: true }
        );
    }

    flush = (): Promise<void> => this.layoutSaver.flush();

    commitChapter = async (chapterId: string, next: TChapterEdit) => {
        const tasks: Promise<unknown>[] = [];
        const range = this.host.chapterRange(chapterId);
        if (range && (next.start !== undefined || next.end !== undefined)) {
            const start = Math.round(next.start ?? range.start);
            const end = Math.max(start, Math.round(next.end ?? range.end));
            if (start !== range.start || end !== range.end) {
                tasks.push(this.saveChapterRange(chapterId, start, end));
            }
        }
        if (next.y !== undefined && Math.round(next.y) !== this.host.chapterY(chapterId)) {
            tasks.push(this.saveChapterY(chapterId, Math.round(next.y)));
        }
        if (tasks.length === 0) runInAction(() => this.host.bumpRevision()); // snap the box back
        await Promise.all(tasks);
    };

    commitTrigger = async (triggerId: string, seconds: number) => {
        const before = this.host.triggers.get(triggerId);
        const time = Math.round(seconds);
        if (!before || this.host.triggerTime(triggerId) === time) {
            runInAction(() => this.host.bumpRevision());
            return;
        }
        const formatted = formatTime(time);
        runInAction(() => this.host.triggers.set(triggerId, { ...before, time: formatted }));
        await this.enqueue(`trigger:${triggerId}`, async () => {
            const version = this.host.triggers.get(triggerId)?.version ?? before.version;
            try {
                const saved = await this.chapterModule.updateTrigger(triggerId, { version, time: formatted });
                runInAction(() => this.host.triggers.set(triggerId, saved));
            } catch (e) {
                const stale = this.chapterModule.staleTrigger(e);
                this.rejectEdit(e, _('Trigger %s', triggerId), () => {
                    if (stale) {
                        const current = stale.current;
                        if (current) this.host.triggers.set(triggerId, current);
                        else this.host.removeTrigger(triggerId);
                    } else {
                        // an earlier queued save may have advanced the version since `before`
                        const latest = this.host.triggers.get(triggerId);
                        if (latest) this.host.triggers.set(triggerId, { ...latest, time: before.time });
                    }
                });
            }
        });
    };

    updateTrigger = async (triggerId: string, body: TUpdateTriggerBody) => {
        const saved = await this.enqueue(`trigger:${triggerId}`, () =>
            this.chapterModule.updateTrigger(triggerId, body)
        );
        runInAction(() => this.host.triggers.set(triggerId, saved));
        return saved;
    };

    remove = (kind: TTimelineItemKind, id: string, fallbackVersion: TVersion): Promise<void> =>
        this.enqueue(`${kind}:${id}`, () => {
            if (kind === 'chapter') {
                const version = this.host.chapters.get(id)?.version ?? fallbackVersion;
                return this.chapterModule.deleteChapter(id, version);
            }
            const version = this.host.triggers.get(id)?.version ?? fallbackVersion;
            return this.chapterModule.deleteTrigger(id, version);
        });

    private saveChapterRange(chapterId: string, start: number, end: number) {
        const before = this.host.chapters.get(chapterId);
        if (!before) return Promise.resolve();
        const timeRange = { start: formatTime(start), end: formatTime(end) };
        runInAction(() => this.host.chapters.set(chapterId, { ...before, timeRange }));
        return this.enqueue(`chapter:${chapterId}`, async () => {
            const version = this.host.chapters.get(chapterId)?.version ?? before.version;
            try {
                const saved = await this.chapterModule.updateChapter(chapterId, { version, timeRange });
                runInAction(() => this.host.chapters.set(chapterId, saved));
            } catch (e) {
                const stale = this.chapterModule.staleChapter(e);
                this.rejectEdit(e, _('Chapter %s', chapterId), () => {
                    if (stale) {
                        const current = stale.current;
                        if (current) this.host.chapters.set(chapterId, current);
                        else this.host.removeChapter(chapterId);
                    } else {
                        // an earlier queued save may have advanced the version since `before`
                        const latest = this.host.chapters.get(chapterId);
                        if (latest) this.host.chapters.set(chapterId, { ...latest, timeRange: before.timeRange });
                    }
                });
            }
        });
    }

    private saveChapterY(chapterId: string, y: number) {
        this.pendingY.set(chapterId, y);
        runInAction(() => this.host.setLayout(withChapterYs(this.host.layout, this.pendingY)));
        this.layoutSaver.markDirty();
        return this.layoutSaver.flush();
    }

    private async saveLayout() {
        const sent = new Map(this.pendingY);
        const saved = await this.chapterModule.saveTimelineLayout(withChapterYs(this.host.layout, sent));
        runInAction(() => {
            for (const [id, y] of sent) if (this.pendingY.get(id) === y) this.pendingY.delete(id);
            this.host.setLayout(withChapterYs(saved, this.pendingY));
        });
    }

    private async rebaseLayout(e: unknown): Promise<TStaleResolution | null> {
        if (!isStaleError(e)) return null;
        const fresh = await this.chapterModule.getTimelineLayout();
        runInAction(() => this.host.setLayout(withChapterYs(fresh, this.pendingY)));
        return 'retry';
    }

    private rejectLayout(e: unknown) {
        this.pendingY.clear();
        this.layoutSaver.markClean();
        this.rejectEdit(e, _('Timeline layout'), () => void this.host.refetchLayout());
    }

    private rejectEdit(e: unknown, what: string, rollback: () => void) {
        runInAction(() => {
            rollback();
            this.host.bumpRevision();
        });
        if (isStaleError(e)) {
            this.ui.notify(_('%s changed on disk; reloaded it, your change was not saved.', what), 'warning');
        } else {
            this.ui.notify(_('%s: saving failed. %s', what, errorMessage(e)), 'error');
        }
    }

    private enqueue<T>(key: string, fn: () => Promise<T>): Promise<T> {
        const prev = this.queues.get(key) ?? Promise.resolve();
        const next = (async () => {
            await prev;
            return fn();
        })();
        this.queues.set(
            key,
            next.catch(() => undefined)
        );
        return next;
    }
}
