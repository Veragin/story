import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { TChapterDto, TChangeEvent, TProjectDto, TTimelineLayoutDto, TTriggerDto } from '@story/protocol';
import type { TModules } from '../../app/useModules';
import type { ChapterModule } from '../../modules/ChapterModule/ChapterModule';
import { errorMessage } from '../../core/http/errorMessage';
import { ApiError } from '../../core/http/ApiError';
import { displayText } from '../../domain/passageText';
import { Subscriptions } from '../../core/events/Subscriptions';
import { formatTime, parseRange, parseTime } from './canvas/timeScale';
import {
    chapterCharacterIds,
    chapterConnections,
    chapterY,
    orderedChapterIds,
    parentChapterIds,
    unplacedItems,
} from './timelineLayout';
import { TimelineEdits } from './TimelineEdits';
import { TimelineUiState } from './TimelineUiState';
import type {
    ITimelineEditsHost,
    TTimelineConnection,
    TTimelineStoreOptions,
    TTimelineUi,
    TTimelineUnplaced,
} from './timelineTypes';
import { nullOnFailure } from '../../utils/nullOnFailure';

export class TimelineStore implements ITimelineEditsHost {
    project: TProjectDto | null = null;
    readonly chapters = observable.map<string, TChapterDto>({}, { deep: false });
    readonly triggers = observable.map<string, TTriggerDto>({}, { deep: false });
    layout: TTimelineLayoutDto | null = null;

    status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
    loadError: string | null = null;
    // makes the view re-sync after a rollback that changed no DTO
    revision = 0;

    readonly uiState: TimelineUiState;
    readonly edits: TimelineEdits;
    readonly openChapter: (chapterId: string) => void;

    private readonly chapterModule: ChapterModule;
    private readonly story: Pick<TModules['story'], 'getProject'>;
    private readonly ui: TTimelineUi;
    private readonly subscriptions: Subscriptions;

    constructor({ modules, ui, openChapter }: TTimelineStoreOptions) {
        this.chapterModule = modules.chapter;
        this.story = modules.story;
        this.ui = ui;
        this.openChapter = openChapter;
        this.uiState = new TimelineUiState({ isChapterVisible: (id) => this.isChapterVisible(id) });
        this.edits = new TimelineEdits({ host: this, chapterModule: modules.chapter, ui });
        this.subscriptions = new Subscriptions({
            events: modules.events,
            subscribe: (events) => [events.subscribe('project', () => void this.reconcileProject())],
            resync: () => void this.load(),
            acquire: () => [
                this.chapterModule.watch('chapter', (e) => void this.onChapterEvent(e)),
                this.chapterModule.watch('trigger', (e) => void this.onTriggerEvent(e)),
                this.chapterModule.watch({ kind: 'layout', id: 'timeline' }, () => void this.refetchLayout()),
                () => void this.edits.flush(),
            ],
            onStart: () => void this.load(),
        });

        makeAutoObservable<TimelineStore, 'chapterModule' | 'story' | 'ui' | 'subscriptions'>(
            this,
            {
                uiState: false,
                edits: false,
                chapterModule: false,
                story: false,
                ui: false,
                subscriptions: false,
                // replaced, never mutated; plain objects go straight into request bodies
                layout: observable.ref,
                project: observable.ref,
            },
            { autoBind: true }
        );
    }

    start = (): (() => void) => this.subscriptions.start();

    get chapterIds(): string[] {
        return orderedChapterIds(this.project, this.chapters);
    }

    get connections(): TTimelineConnection[] {
        return chapterConnections(this.chapters);
    }

    get unplaced(): TTimelineUnplaced {
        return unplacedItems(this.chapters, this.triggers);
    }

    get characters() {
        return this.project?.characters ?? [];
    }

    get selectedChapterId(): string | null {
        const selected = this.uiState.selected;
        return selected?.kind === 'chapter' && this.chapters.has(selected.id) ? selected.id : null;
    }

    chapterRange = (chapterId: string) => {
        const dto = this.chapters.get(chapterId);
        return dto ? parseRange(dto.timeRange) : null;
    };

    triggerTime = (triggerId: string) => parseTime(this.triggers.get(triggerId)?.time);

    chapterTitle = (chapterId: string) => {
        const dto = this.chapters.get(chapterId);
        return dto ? displayText(dto.title, chapterId) : chapterId;
    };

    chapterY = (chapterId: string): number => chapterY(this.layout, this.chapterIds, chapterId);

    isChapterVisible = (chapterId: string) => {
        const characterId = this.uiState.characterId;
        return (
            characterId === null || chapterCharacterIds(this.project, this.chapters, chapterId).includes(characterId)
        );
    };

    parentChapterIds = (chapterId: string): string[] => parentChapterIds(this.connections, chapterId);

    setLayout(layout: TTimelineLayoutDto) {
        this.layout = layout;
    }

    bumpRevision() {
        this.revision++;
    }

    removeChapter(chapterId: string) {
        this.chapters.delete(chapterId);
        if (this.uiState.isSelected('chapter', chapterId)) this.uiState.select(null);
    }

    removeTrigger(triggerId: string) {
        this.triggers.delete(triggerId);
        if (this.uiState.isSelected('trigger', triggerId)) this.uiState.select(null);
    }

    load = async () => {
        runInAction(() => {
            if (this.status !== 'ready') this.status = 'loading';
        });
        try {
            const [project, layout] = await Promise.all([
                this.story.getProject(),
                this.chapterModule.getTimelineLayout(),
            ]);
            // one unloadable chapter / trigger (e.g. 422) must not fail the whole timeline
            const [chapters, triggers] = await Promise.all([
                Promise.all(project.chapters.map((c) => nullOnFailure(this.chapterModule.getChapter(c.id)))),
                Promise.all(project.triggers.map((t) => nullOnFailure(this.chapterModule.getTrigger(t.id)))),
            ]);
            runInAction(() => {
                this.project = project;
                this.layout = layout;
                this.chapters.replace(chapters.filter((c) => c !== null).map((c) => [c.chapterId, c]));
                this.triggers.replace(triggers.filter((t) => t !== null).map((t) => [t.triggerId, t]));
                this.status = 'ready';
                this.loadError = null;
                this.dropStaleSelection();
            });
        } catch (e) {
            runInAction(() => {
                this.status = 'error';
                this.loadError = errorMessage(e);
            });
        }
    };

    refetchChapter = async (chapterId: string) => {
        try {
            const dto = await this.chapterModule.getChapter(chapterId);
            runInAction(() => this.chapters.set(chapterId, dto));
        } catch (e) {
            if (e instanceof ApiError && e.isNotFound) this.removeChapter(chapterId);
        }
    };

    refetchTrigger = async (triggerId: string) => {
        try {
            const dto = await this.chapterModule.getTrigger(triggerId);
            runInAction(() => this.triggers.set(triggerId, dto));
        } catch (e) {
            if (e instanceof ApiError && e.isNotFound) runInAction(() => this.removeTrigger(triggerId));
        }
    };

    refetchLayout = async () => {
        try {
            const layout = await this.chapterModule.getTimelineLayout();
            runInAction(() => (this.layout = layout));
        } catch {
            // keep the last layout
        }
    };

    reconcileProject = async () => {
        let project: TProjectDto;
        try {
            project = await this.story.getProject();
        } catch {
            return;
        }
        runInAction(() => (this.project = project));
        const chapterIds = new Set(project.chapters.map((c) => c.id));
        const triggerIds = new Set(project.triggers.map((t) => t.id));
        runInAction(() => {
            for (const id of [...this.chapters.keys()]) if (!chapterIds.has(id)) this.removeChapter(id);
            for (const id of [...this.triggers.keys()]) if (!triggerIds.has(id)) this.removeTrigger(id);
        });
        await Promise.all([
            ...[...chapterIds].filter((id) => !this.chapters.has(id)).map((id) => this.refetchChapter(id)),
            ...[...triggerIds].filter((id) => !this.triggers.has(id)).map((id) => this.refetchTrigger(id)),
        ]);
    };

    deleteSelected = async () => {
        const selection = this.uiState.selected;
        if (!selection) return false;
        const isChapter = selection.kind === 'chapter';
        const trigger = isChapter ? undefined : this.triggers.get(selection.id);
        const dto = isChapter ? this.chapters.get(selection.id) : trigger;
        if (!dto) return false;
        const name = trigger ? displayText(trigger.name, selection.id) : this.chapterTitle(selection.id);
        const ok = await this.ui.confirm({
            title: isChapter ? _('Delete chapter %s?', name) : _('Delete trigger %s?', name),
            message: isChapter
                ? _('This deletes the chapter "%s" with all of its passages.', selection.id)
                : _('This deletes the time trigger "%s".', selection.id),
            danger: true,
        });
        if (!ok) return false;
        try {
            await this.edits.remove(selection.kind, selection.id, dto.version);
            runInAction(() => {
                if (isChapter) this.removeChapter(selection.id);
                else this.removeTrigger(selection.id);
            });
            void this.reconcileProject();
            // its chapter's triggers list (and version) changed
            if (trigger) await this.refetchChapter(trigger.chapterId);
            return true;
        } catch (e) {
            const staleChapter = isChapter ? this.chapterModule.staleChapter(e) : null;
            const staleTrigger = isChapter ? null : this.chapterModule.staleTrigger(e);
            if (e instanceof ApiError && e.isReferenced) {
                this.ui.showReferences({ title: _('%s is still referenced', name), references: e.references });
            } else if (staleChapter || staleTrigger) {
                runInAction(() => {
                    if (staleChapter?.current) this.chapters.set(selection.id, staleChapter.current);
                    else if (staleTrigger?.current) this.triggers.set(selection.id, staleTrigger.current);
                    else if (isChapter) this.removeChapter(selection.id);
                    else this.removeTrigger(selection.id);
                });
                this.ui.notify(_('%s changed on disk; reloaded it, nothing was deleted.', name), 'warning');
            } else {
                this.ui.notify(_('Deleting %s failed. %s', name, errorMessage(e)), 'error');
            }
            return false;
        }
    };

    createChapter = async (
        body: { chapterId: string; location: string; start: number; title?: string },
        { select = true }: { select?: boolean } = {}
    ) => {
        const start = Math.round(body.start);
        const dto = await this.chapterModule.createChapter({
            chapterId: body.chapterId,
            title: body.title || body.chapterId,
            location: body.location,
            timeRange: { start: formatTime(start), end: formatTime(start + 24 * 3600) },
        });
        runInAction(() => {
            this.chapters.set(dto.chapterId, dto);
            if (select) this.uiState.select({ kind: 'chapter', id: dto.chapterId });
        });
        void this.reconcileProject();
        return dto;
    };

    createTrigger = async (body: { chapterId: string; triggerId: string; time: number; name?: string }) => {
        const dto = await this.chapterModule.createTrigger(body.chapterId, {
            triggerId: body.triggerId,
            name: body.name || body.triggerId,
            time: formatTime(Math.round(body.time)),
        });
        runInAction(() => {
            this.triggers.set(dto.triggerId, dto);
            if (!this.uiState.showTriggers) this.uiState.revealTriggers();
            this.uiState.select({ kind: 'trigger', id: dto.triggerId });
        });
        void this.reconcileProject();
        await this.refetchChapter(body.chapterId); // its triggerIds and version changed
        return dto;
    };

    private onChapterEvent = async (e: TChangeEvent) => {
        if (e.op === 'deleted' || e.version === null) {
            this.removeChapter(e.id);
            await this.reconcileProject();
            return;
        }
        await this.refetchChapter(e.id);
        if (e.op === 'created') await this.reconcileProject();
    };

    private onTriggerEvent = async (e: TChangeEvent) => {
        if (e.id === '*') {
            // '*' = hand edit of a chapter's triggers.ts
            await this.reconcileProject();
            const ids = [...this.triggers.values()]
                .filter((t) => e.chapterId === undefined || t.chapterId === e.chapterId)
                .map((t) => t.triggerId);
            await Promise.all(ids.map((id) => this.refetchTrigger(id)));
            return;
        }
        // adding / removing a trigger also bumps its chapter's version
        const chapterId = e.chapterId ?? this.triggers.get(e.id)?.chapterId;
        if (e.op === 'deleted' || e.version === null) {
            runInAction(() => this.removeTrigger(e.id));
            await Promise.all([this.reconcileProject(), chapterId && this.refetchChapter(chapterId)]);
            return;
        }
        await this.refetchTrigger(e.id);
        if (e.op === 'created') {
            await Promise.all([this.reconcileProject(), chapterId && this.refetchChapter(chapterId)]);
        }
    };

    private dropStaleSelection() {
        const s = this.uiState.selected;
        if (!s) return;
        const exists = s.kind === 'chapter' ? this.chapters.has(s.id) : this.triggers.has(s.id);
        if (!exists) this.uiState.select(null);
    }
}
