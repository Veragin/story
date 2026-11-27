import { action, computed, makeObservable, observable, runInAction } from 'mobx';
import type { TChapterDto, TDiagnosticDto, TUpdateChapterBody } from '@story/protocol';
import type { TVisualizerApi } from '../../api';
import { errorMessage } from '../../core/http/errorMessage';
import { ApiError } from '../../core/http/ApiError';
import { isStaleError } from '../../core/http/staleConflict';
import { isChapterDto } from '../../domain/dtoGuards';
import { NO_DIAGNOSTICS } from '../../components/inputs/inputTypes';
import type { IEditorSource } from '../resourceEditor/editorSource';
import { getUiState, removeUiState, setUiState } from '../../core/uiState';
import { mapDiagnostics, type TDiagnosticIndex } from '../../domain/diagnostics';
import { CHAPTER_INFO_FIELDS, chapterFieldPaths, chapterInfoOf, type TChapterInfoValue } from './chapterInfo';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';

const draftKey = (chapterId: string) => `chapter-info-draft:${chapterId}`;
const NO_DIAGNOSTIC_INDEX: TDiagnosticIndex = { byField: new Map(), unmapped: [] };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class ChapterInfoEditorStore implements IEditorSource {
    chapter: TChapterDto | null = null;
    draft: TChapterInfoValue | null = null;
    saving = false;
    error: string | null = null;
    diagnostics: TDiagnosticDto[] = [];
    // current: null when the chapter was deleted
    conflict: { current: TChapterDto | null } | null = null;

    private readonly subscriptions: Subscriptions;

    constructor(
        readonly chapterId: string,
        private readonly api: TVisualizerApi,
        events?: StoryEvents
    ) {
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.subscribe({ kind: 'chapter', id: chapterId }, () => void this.onExternal())],
            onStart: () => void this.load(),
        });
        makeObservable<this, 'diagnosticIndex'>(this, {
            chapter: observable.ref,
            draft: observable.ref,
            saving: observable,
            error: observable,
            diagnostics: observable.ref,
            conflict: observable.ref,
            patch: computed,
            dirty: computed,
            stale: computed,
            diagnosticIndex: computed,
            setDraft: action.bound,
            reset: action,
            reloadFromDisk: action,
            onExternal: action,
            discard: action,
        });
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    get patch(): Partial<TChapterInfoValue> {
        if (!this.chapter || !this.draft) return {};
        const base = chapterInfoOf(this.chapter);
        const patch: Partial<TChapterInfoValue> = {};
        for (const f of CHAPTER_INFO_FIELDS) {
            if (!same(this.draft[f], base[f])) Object.assign(patch, { [f]: this.draft[f] });
        }
        return patch;
    }

    get dirty() {
        return Object.keys(this.patch).length > 0;
    }

    get stale() {
        return this.conflict;
    }

    // without diagnostics the draft is not read, so typing does not re-render the fields that ask
    private get diagnosticIndex(): TDiagnosticIndex {
        if (this.diagnostics.length === 0) return NO_DIAGNOSTIC_INDEX;
        return mapDiagnostics(this.diagnostics, chapterFieldPaths(this.draft));
    }

    diagnosticsFor = (path: string): readonly TDiagnosticDto[] =>
        this.diagnosticIndex.byField.get(path) ?? NO_DIAGNOSTICS;

    get unmappedDiagnostics() {
        return this.diagnosticIndex.unmapped;
    }

    async load() {
        try {
            const chapter = await this.api.getChapter(this.chapterId);
            runInAction(() => {
                this.chapter = chapter;
                const saved = getUiState<{ version: string; draft: TChapterInfoValue } | null>(
                    draftKey(this.chapterId),
                    null
                );
                // a draft saved before a field was editable lacks it
                this.draft = { ...chapterInfoOf(chapter), ...saved?.draft };
                if (saved && saved.version !== chapter.version && this.dirty) this.conflict = { current: chapter };
            });
        } catch (e) {
            runInAction(() => (this.error = errorMessage(e)));
        }
    }

    setDraft(draft: TChapterInfoValue) {
        this.draft = draft;
        if (this.chapter && this.dirty) setUiState(draftKey(this.chapterId), { version: this.chapter.version, draft });
        else removeUiState(draftKey(this.chapterId));
    }

    async save(): Promise<boolean> {
        if (!this.chapter || !this.dirty) return true;
        runInAction(() => {
            this.saving = true;
            this.error = null;
        });
        try {
            const body: TUpdateChapterBody = { version: this.chapter.version, ...this.patch };
            const saved = await this.api.updateChapter(this.chapterId, body);
            runInAction(() => {
                this.chapter = saved;
                this.draft = chapterInfoOf(saved);
                this.diagnostics = [];
                this.conflict = null;
                this.saving = false;
            });
            removeUiState(draftKey(this.chapterId));
            return true;
        } catch (e) {
            runInAction(() => {
                this.saving = false;
                if (isStaleError(e, isChapterDto)) this.conflict = { current: e.current };
                else if (e instanceof ApiError && e.isInvalid) this.diagnostics = e.diagnostics;
                else this.error = errorMessage(e);
            });
            return false;
        }
    }

    reset() {
        if (this.chapter) this.draft = chapterInfoOf(this.chapter);
        this.conflict = null;
        this.diagnostics = [];
        this.error = null;
        removeUiState(draftKey(this.chapterId));
    }

    reloadFromDisk() {
        const current = this.conflict?.current;
        if (current) this.chapter = current;
        this.reset();
    }

    // untouched fields take the disk's value, so only the author's edits overwrite
    keepMine(): Promise<boolean> {
        const current = this.conflict?.current;
        if (!current || !this.chapter || !this.draft) return Promise.resolve(false);
        const base = chapterInfoOf(this.chapter);
        const disk = chapterInfoOf(current);
        const draft = { ...this.draft };
        for (const f of CHAPTER_INFO_FIELDS) {
            if (same(draft[f], base[f])) Object.assign(draft, { [f]: disk[f] });
        }
        runInAction(() => {
            this.chapter = current;
            this.draft = draft;
            this.conflict = null;
        });
        return this.save();
    }

    async onExternal() {
        const current = await this.api.getChapter(this.chapterId).catch(() => null);
        runInAction(() => {
            if (!current) {
                this.conflict = { current: null };
            } else if (current.version !== this.chapter?.version) {
                if (this.dirty) this.conflict = { current };
                else {
                    this.chapter = current;
                    this.draft = chapterInfoOf(current);
                }
            }
        });
    }

    discard() {
        this.reset();
    }
}
