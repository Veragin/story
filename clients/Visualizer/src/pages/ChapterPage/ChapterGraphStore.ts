import { makeAutoObservable, observable, runInAction } from 'mobx';
import type { TPoint } from '@story/shared';
import {
    EMPTY_VERSION,
    type TChapterDto,
    type TChapterLayoutDto,
    type TPassageDto,
    type TPassageEdgeDto,
    type TProjectDto,
    type TSourceOwner,
} from '@story/protocol';
import type { TModules } from '../../app/useModules';
import type { ChapterModule } from '../../modules/ChapterModule/ChapterModule';
import { errorMessage } from '../../core/http/errorMessage';
import { displayText, extractEdges, passageTitle } from '../../domain/passageText';
import type { TOption } from '../../utils/option';
import { getUiState, setUiState } from '../../core/uiState';
import type { TAutoSaveStatus } from '../../core/AutoSaver';
import { coalesce } from '../../utils/coalesce';
import { BOX, GAP, placeMissing } from './canvas/autoLayout';
import { buildGraph, type TGraph } from './canvas/buildGraph';
import { PassageEditorStore } from './PassageEditor/PassageEditorStore';
import type { TPassageParent } from './PassageEditor/types';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';
import { ChapterLayoutSaver } from './ChapterLayoutSaver';
import { createChapterActions, type TChapterActions } from './chapterActions';
import {
    CHAPTER_UI_KEYS,
    LAYOUT_SAVE_MS,
    type IChapterActionsHost,
    type IChapterLayoutHost,
    type TChapterCharacter,
    type TChapterGraphOptions,
} from './chapterTypes';
import { nullOnFailure } from '../../utils/nullOnFailure';

export class ChapterGraphStore implements IChapterLayoutHost, IChapterActionsHost {
    readonly chapterId: string;
    readonly actions: TChapterActions;
    private readonly chapters: ChapterModule;
    private readonly story: Pick<TModules['story'], 'getProject'>;
    private readonly layoutSaver: ChapterLayoutSaver;
    private readonly subscriptions: Subscriptions;

    status: 'loading' | 'ready' | 'error' = 'loading';
    loadError: string | null = null;

    chapter: TChapterDto | null = null;
    passages: TPassageDto[] = [];
    rawEdges: TPassageEdgeDto[] = [];
    layout: TChapterLayoutDto | null = null;
    project: TProjectDto | null = null;
    finishOptions: TOption[] = [];

    autoPositions: Record<string, TPoint> = {};

    selectedIds: readonly string[];
    editor: PassageEditorStore | null = null;

    private pendingEditorId: string | null;

    constructor({ chapterId, modules, ui, saveDelayMs = LAYOUT_SAVE_MS }: TChapterGraphOptions) {
        this.chapterId = chapterId;
        this.chapters = modules.chapter;
        this.story = modules.story;
        this.layoutSaver = new ChapterLayoutSaver({ host: this, chapters: modules.chapter, delayMs: saveDelayMs });
        this.actions = createChapterActions({ host: this, chapters: modules.chapter, ui });
        this.subscriptions = new Subscriptions({
            events: modules.events,
            subscribe: (events) => this.subscribe(events),
            resync: () => void this.refetchAll(),
            acquire: () => [...this.watch(), () => void this.layoutSaver.flush()],
            onStart: () => void this.load(),
        });
        const restored = getUiState<string | null>(CHAPTER_UI_KEYS.selected(chapterId), null);
        this.selectedIds = restored ? [restored] : [];
        this.pendingEditorId = getUiState<string | null>(CHAPTER_UI_KEYS.editor(chapterId), null);

        makeAutoObservable<
            ChapterGraphStore,
            'chapters' | 'story' | 'layoutSaver' | 'subscriptions' | 'pendingEditorId'
        >(
            this,
            {
                actions: false,
                chapters: false,
                story: false,
                layoutSaver: false,
                subscriptions: false,
                pendingEditorId: false,
                chapter: observable.ref,
                passages: observable.ref,
                rawEdges: observable.ref,
                layout: observable.ref,
                project: observable.ref,
                finishOptions: observable.ref,
                autoPositions: observable.ref,
                selectedIds: observable.ref,
                editor: observable.ref,
            },
            { autoBind: true }
        );
    }

    get graph(): TGraph {
        return buildGraph(this.passages, this.liveEdges);
    }

    // unsaved editor links replace saved ones so arrows appear before Save
    private get liveEdges(): TPassageEdgeDto[] {
        const draft = this.editor?.dirty ? this.editor.draft : null;
        if (!draft) return this.rawEdges;
        // other chapters' passages are known only as server-resolved targets
        const known = new Set([
            ...this.passages.map((p) => p.passageId),
            ...this.rawEdges.filter((e) => e.resolved).map((e) => e.to),
        ]);
        const saved = this.rawEdges.filter((e) => e.from === draft.passageId);
        // a target being typed would flash a red box per keystroke
        const drafted = extractEdges([draft], known).filter((e) => e.resolved || saved.some((s) => s.to === e.to));
        return [...this.rawEdges.filter((e) => e.from !== draft.passageId), ...drafted];
    }

    parentsOf(passageId: string): TPassageParent[] {
        const parents = new Map<string, TPassageParent>();
        for (const { from, to, kind } of this.liveEdges) {
            if (to !== passageId || from === passageId || parents.has(from)) continue;
            const parent = this.passages.find((p) => p.passageId === from);
            if (parent) parents.set(from, { id: from, label: passageTitle(parent), kind });
        }
        return [...parents.values()];
    }

    get positions(): Record<string, TPoint> {
        const result: Record<string, TPoint> = {};
        const saved = this.layout?.passages ?? {};
        for (const n of this.graph.nodes) {
            const p = saved[n.id] ?? this.autoPositions[n.id];
            if (p) result[n.id] = p;
        }
        const perSource = new Map<string, number>();
        for (const e of this.graph.edges) {
            if (result[e.to] || !this.graph.ghosts.some((g) => g.id === e.to)) continue;
            const src = result[e.from];
            if (!src) continue;
            const i = perSource.get(e.from) ?? 0;
            perSource.set(e.from, i + 1);
            result[e.to] = { x: src.x + BOX.width + GAP.x, y: src.y + i * (BOX.height / 2 + GAP.y / 2) };
        }
        return result;
    }

    get chapterTitle(): string {
        return this.chapter ? displayText(this.chapter.title, this.chapterId) : this.chapterId;
    }

    get chapterCharacters(): TChapterCharacter[] {
        return (this.chapter?.characters ?? []).map((c) => ({
            id: c.characterId,
            name: this.characterName(c.characterId),
            passageCount: c.passageCount,
            passageIds: c.passageIds,
        }));
    }

    get availableCharacters(): { id: string; name: string }[] {
        const inChapter = new Set(this.chapter?.characters.map((c) => c.characterId));
        return (this.project?.characters ?? []).filter((c) => !inChapter.has(c.id));
    }

    get saveStatus(): TAutoSaveStatus {
        return this.layoutSaver.status;
    }

    get saveError(): string | null {
        return this.layoutSaver.error;
    }

    get selectedId(): string | null {
        return this.selectedIds.length === 1 ? (this.selectedIds[0] ?? null) : null;
    }

    get selectedPassage(): TPassageDto | null {
        return this.passages.find((p) => p.passageId === this.selectedId) ?? null;
    }

    characterName(characterId: string): string {
        return this.project?.characters.find((c) => c.id === characterId)?.name ?? characterId;
    }

    async load(): Promise<void> {
        try {
            const [chapter, list, layout, project] = await Promise.all([
                this.chapters.getChapter(this.chapterId),
                this.chapters.listPassages(this.chapterId),
                this.chapters.getChapterLayout(this.chapterId),
                nullOnFailure(this.story.getProject()),
            ]);
            runInAction(() => {
                this.chapter = chapter;
                this.project = project;
                this.applyLayout(layout);
                this.applyPassages(list.passages, list.edges);
                this.status = 'ready';
                this.loadError = null;
            });
            if (this.pendingEditorId) {
                const id = this.pendingEditorId;
                this.pendingEditorId = null;
                if (this.passages.some((p) => p.passageId === id)) this.openEditor(id);
            }
        } catch (e) {
            runInAction(() => {
                this.status = 'error';
                this.loadError = errorMessage(e);
            });
        }
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    private watch(): (() => void)[] {
        const ch = this.chapterId;
        return [
            this.chapters.watch({ kind: 'chapter', id: ch }, (e) => {
                if (e.op === 'deleted') {
                    runInAction(() => {
                        this.status = 'error';
                        this.loadError = _('Chapter %s was deleted', ch);
                    });
                    return;
                }
                // a character change also adds / removes passages
                void this.refetchChapter();
                void this.refetchPassages();
            }),
            this.chapters.watch({ kind: 'passage', chapterId: ch }, () => void this.refetchPassages()),
            this.chapters.watch({ kind: 'layout', id: `chapters/${ch}` }, () => void this.refetchLayout()),
        ];
    }

    private subscribe(events: StoryEvents): (() => void)[] {
        return [
            events.subscribe('project', () => void this.refetchProject()),
            events.subscribe('entity', (e) => {
                if (e.id.startsWith('characters/') || e.id === '*') void this.refetchProject();
            }),
        ];
    }

    refetchChapter = coalesce(async () => {
        const chapter = await nullOnFailure(this.chapters.getChapter(this.chapterId));
        if (chapter) this.setChapter(chapter);
    });

    refetchPassages = coalesce(async () => {
        const list = await nullOnFailure(this.chapters.listPassages(this.chapterId));
        if (list) this.applyPassages(list.passages, list.edges);
    });

    refetchLayout = coalesce(async () => {
        const layout = await nullOnFailure(this.chapters.getChapterLayout(this.chapterId));
        if (layout) this.applyLayout(layout);
    });

    refetchProject = coalesce(async () => {
        const project = await nullOnFailure(this.story.getProject());
        if (project) runInAction(() => (this.project = project));
    });

    refetchAll = async () => {
        await Promise.all([this.refetchChapter(), this.refetchPassages(), this.refetchLayout(), this.refetchProject()]);
    };

    private applyPassages(passages: TPassageDto[], edges: TPassageEdgeDto[]) {
        this.passages = passages;
        this.rawEdges = edges;
        this.fillAutoPositions();
        const alive = this.selectedIds.filter((id) => passages.some((p) => p.passageId === id));
        if (alive.length !== this.selectedIds.length) this.setSelection(alive);
        if (this.editor) this.editor.onExternal(passages.find((p) => p.passageId === this.editor?.passageId) ?? null);
    }

    setChapter(chapter: TChapterDto) {
        this.chapter = chapter;
    }

    applyLayout(layout: TChapterLayoutDto) {
        this.layout = this.layoutSaver.withPendingMoves(layout);
        this.fillAutoPositions();
    }

    private fillAutoPositions() {
        const { nodes, edges } = this.graph;
        const fixed: Record<string, TPoint> = { ...this.autoPositions, ...(this.layout?.passages ?? {}) };
        const layoutNodes = nodes.map((n) => ({ id: n.id, group: n.characterId }));
        const added = placeMissing(layoutNodes, edges, fixed);
        if (Object.keys(added).length > 0) this.autoPositions = { ...this.autoPositions, ...added };
    }

    select(passageId: string | null) {
        this.setSelection(passageId ? [passageId] : []);
    }

    isSelected(passageId: string): boolean {
        return this.selectedIds.includes(passageId);
    }

    toggleSelected(passageId: string) {
        this.setSelection(
            this.isSelected(passageId)
                ? this.selectedIds.filter((id) => id !== passageId)
                : [...this.selectedIds, passageId]
        );
    }

    addToSelection(passageIds: readonly string[]) {
        const added = passageIds.filter((id) => !this.isSelected(id));
        if (added.length > 0) this.setSelection([...this.selectedIds, ...added]);
    }

    private setSelection(passageIds: readonly string[]) {
        this.selectedIds = passageIds;
        setUiState(CHAPTER_UI_KEYS.selected(this.chapterId), this.selectedId ?? undefined);
    }

    openEditor(passageId: string) {
        const passage = this.passages.find((p) => p.passageId === passageId);
        if (!passage) return;
        if (this.editor?.passageId === passageId) return;
        this.editor = new PassageEditorStore({
            passage,
            modules: { chapter: this.chapters },
            onSaved: (saved) => this.onPassageSaved(saved),
            onGone: () => this.closeEditor(),
        });
        setUiState(CHAPTER_UI_KEYS.editor(this.chapterId), passageId);
        if (passage.type === 'finish') void this.loadFinishOptions(passage.characterId);
    }

    async loadFinishOptions(characterId: string): Promise<void> {
        const chapters = (this.project?.chapters ?? []).filter(
            (c) => c.id !== this.chapterId && c.characterIds.includes(characterId)
        );
        const loaded = await Promise.all(
            chapters.map(async (entry) => ({
                entry,
                chapter: await nullOnFailure(this.chapters.getChapter(entry.id)),
            }))
        );
        const options = loaded.flatMap(({ entry, chapter }) =>
            (chapter?.characters.find((c) => c.characterId === characterId)?.passageIds ?? []).map((id) => ({
                id,
                label: entry.name,
            }))
        );
        runInAction(() => (this.finishOptions = options));
    }

    closeEditor() {
        this.editor = null;
        setUiState(CHAPTER_UI_KEYS.editor(this.chapterId), undefined);
    }

    private onPassageSaved(saved: TPassageDto) {
        runInAction(() => {
            this.passages = this.passages.map((p) => (p.passageId === saved.passageId ? saved : p));
        });
        // edges come from the server's static extraction
        void this.refetchPassages();
    }

    setPosition(passageId: string, p: TPoint) {
        this.setPositions({ [passageId]: p });
    }

    setPositions(points: Readonly<Record<string, TPoint>>) {
        const rounded = Object.fromEntries(
            Object.entries(points).map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }])
        );
        this.layout = {
            chapterId: this.chapterId,
            version: this.layout?.version ?? EMPTY_VERSION,
            passages: { ...(this.layout?.passages ?? {}), ...rounded },
        };
        for (const [id, point] of Object.entries(rounded)) this.layoutSaver.move(id, point);
    }

    flushLayout(): Promise<void> {
        return this.layoutSaver.flush();
    }

    sourceTarget(passageId?: string): { owner: TSourceOwner; id: string } {
        return passageId ? { owner: 'passage', id: passageId } : { owner: 'chapter', id: this.chapterId };
    }
}
