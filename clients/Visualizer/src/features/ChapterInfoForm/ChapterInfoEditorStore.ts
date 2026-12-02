import { makeAutoObservable, runInAction } from 'mobx';
import {
    isCode,
    type TChapterDto,
    type TDataTypeDto,
    type TDiagnosticDto,
    type TTypeDefaultContext,
} from '@story/protocol';
import { deepEqual } from '@story/shared';
import type { TModules } from '../../app/useModules';
import type { ChapterModule } from '../../modules/ChapterModule/ChapterModule';
import { errorMessage } from '../../core/http/errorMessage';
import { writeResult } from '../../core/http/writeResult';
import { DraftResource } from '../../core/DraftResource/DraftResource';
import { NO_DIAGNOSTICS } from '../../components/inputs/inputTypes';
import { isChapterDto } from '../../domain/dtoGuards';
import { mapDiagnostics, type TDiagnosticIndex } from '../../domain/diagnostics';
import {
    CHAPTER_INFO_FIELDS,
    chapterFieldPaths,
    chapterInfoOf,
    migrateInit,
    type TChapterInfoValue,
} from './chapterInfo';
import { Subscriptions } from '../../core/events/Subscriptions';

const NO_DIAGNOSTIC_INDEX: TDiagnosticIndex = { byField: new Map(), unmapped: [] };

type TChapterInfoEditorOptions = {
    chapterId: string;
    modules: Pick<TModules, 'chapter'>;
};

const chapterInfoPatch = (base: TChapterDto, draft: TChapterInfoValue): Partial<TChapterInfoValue> => {
    const info = chapterInfoOf(base);
    const patch: Partial<TChapterInfoValue> = {};
    for (const f of CHAPTER_INFO_FIELDS) {
        if (!deepEqual(draft[f], info[f])) Object.assign(patch, { [f]: draft[f] });
    }
    return patch;
};

export class ChapterInfoEditorStore {
    readonly chapterId: string;
    readonly resource: DraftResource<TChapterDto, TChapterInfoValue>;
    private readonly chapters: ChapterModule;
    private readonly subscriptions: Subscriptions;

    constructor({ chapterId, modules }: TChapterInfoEditorOptions) {
        this.chapterId = chapterId;
        this.chapters = modules.chapter;
        this.subscriptions = new Subscriptions({
            acquire: () => [this.chapters.watch({ kind: 'chapter', id: chapterId }, () => void this.onExternal())],
            onStart: () => void this.load(),
        });
        this.resource = new DraftResource<TChapterDto, TChapterInfoValue>({
            toDraft: chapterInfoOf,
            sameDraft: deepEqual,
            parseCurrent: (current) => (isChapterDto(current) ? current : null),
            write: (base, draft, version) =>
                writeResult(() =>
                    this.chapters.updateChapter(chapterId, { version, ...chapterInfoPatch(base, draft) })
                ),
            onGone: () => this.resource.showLoadError(_('Chapter %s was deleted', chapterId)),
            persistKey: `chapter-info:${chapterId}`,
            // a draft saved before a field was editable lacks it
            reviveDraft: (stored, base) => ({ ...chapterInfoOf(base), ...stored }),
        });
        makeAutoObservable<ChapterInfoEditorStore, 'chapters'>(
            this,
            { chapters: false, resource: false },
            { autoBind: true }
        );
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    get chapter(): TChapterDto | null {
        return this.resource.base;
    }

    get draft(): TChapterInfoValue | null {
        return this.resource.draft;
    }

    get patch(): Partial<TChapterInfoValue> {
        const { base, draft } = this.resource;
        return base && draft ? chapterInfoPatch(base, draft) : {};
    }

    // without diagnostics the draft is not read, so typing does not re-render the fields that ask
    private get diagnosticIndex(): TDiagnosticIndex {
        const { diagnostics } = this.resource;
        if (diagnostics.length === 0) return NO_DIAGNOSTIC_INDEX;
        return mapDiagnostics(diagnostics, chapterFieldPaths(this.resource.draft));
    }

    diagnosticsFor = (path: string): readonly TDiagnosticDto[] =>
        this.diagnosticIndex.byField.get(path) ?? NO_DIAGNOSTICS;

    get unmappedDiagnostics() {
        return this.diagnosticIndex.unmapped;
    }

    async load() {
        this.resource.startLoading();
        try {
            const chapter = await this.chapters.getChapter(this.chapterId);
            runInAction(() => this.resource.load(chapter));
        } catch (e) {
            runInAction(() => this.resource.showLoadError(errorMessage(e)));
        }
    }

    setDraft(draft: TChapterInfoValue) {
        this.resource.edit(draft);
    }

    save(): Promise<boolean> {
        if (!this.resource.dirty) return Promise.resolve(true);
        return this.resource.save();
    }

    setDataType(dataType: TDataTypeDto, renames: Record<string, string>, types: TTypeDefaultContext) {
        const draft = this.resource.draft;
        if (!draft) return;
        this.resource.edit({
            ...draft,
            dataType,
            init: dataType.fields
                ? migrateInit(draft.init, draft.dataType?.fields ?? [], dataType.fields, renames, types)
                : draft.init,
        });
    }

    addCreatedChild(chapterId: string): Promise<boolean> {
        const draft = this.resource.draft;
        if (!draft || isCode(draft.children)) return Promise.resolve(false);
        this.resource.edit({ ...draft, children: [...draft.children, { chapterId, condition: '' }] });
        return this.save();
    }

    discard() {
        this.resource.discard();
    }

    async onExternal() {
        let current: TChapterDto;
        try {
            current = await this.chapters.getChapter(this.chapterId);
        } catch {
            runInAction(() => this.resource.markDeleted());
            return;
        }
        runInAction(() => this.resource.external(current));
    }
}
