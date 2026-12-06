import { makeAutoObservable, observable, toJS } from 'mobx';
import type { TPassageDto, TPassageType, TUpdatePassageBody } from '@story/protocol';
import { deepEqual } from '@story/shared';
import type { TModules } from '../../../app/useModules';
import type { ChapterModule } from '../../../modules/ChapterModule/ChapterModule';
import { writeResult } from '../../../core/http/writeResult';
import { DraftResource } from '../../../core/DraftResource/DraftResource';
import { isPassageDto } from '../../../domain/dtoGuards';
import { mapDiagnostics, passageFieldPaths, type TDiagnosticIndex } from '../../../domain/diagnostics';
import { saveEditorMode, savedEditorMode, type TEditorMode } from './editorMode';
import { changePassageType, defaultPassage, type TTarget } from './passageTypeChange';

const EDITABLE_FIELDS: Record<TPassageType, readonly string[]> = {
    start: ['docComment', 'isReady', 'split', 'execute', 'description', 'nextPassageId'],
    screen: ['docComment', 'isReady', 'split', 'execute', 'title', 'image', 'body'],
    linear: ['docComment', 'isReady', 'split', 'execute', 'title', 'image', 'body', 'nextPassageId'],
    redirect: ['docComment', 'isReady', 'split', 'execute', 'body'],
    finish: ['docComment', 'isReady', 'split', 'execute', 'nextPassageId'],
};

const REMOVABLE_FIELDS: readonly string[] = ['execute', 'nextPassageId'];

type TPassagePatch = Omit<TUpdatePassageBody, 'version'>;

export type TDroppedTargets = {
    from: TPassageType;
    targets: TTarget[];
};

type TPassageEditorOptions = {
    passage: TPassageDto;
    modules: Pick<TModules, 'chapter'>;
    onSaved?: (passage: TPassageDto) => void;
    onGone?: () => void;
};

const clone = <T>(value: T): T => structuredClone(toJS(value));

// a removed optional field (`execute`, `nextPassageId`) is sent as `null`; a new type is sent with all its fields
const passagePatch = (base: TPassageDto, draft: TPassageDto): TPassagePatch => {
    const before = new Map(Object.entries(base));
    const after = new Map(Object.entries(draft));
    if (draft.type !== base.type) {
        return {
            type: draft.type,
            ...Object.fromEntries(EDITABLE_FIELDS[draft.type].map((field) => [field, after.get(field) ?? null])),
        };
    }
    return Object.fromEntries(
        EDITABLE_FIELDS[base.type]
            .filter((field) => !deepEqual(after.get(field), before.get(field)))
            .map((field) => [field, after.get(field) ?? null])
    );
};

// fills fields added after the draft was stored (`split`); a missing removable field was removed by the author.
// A draft of another type takes them from the defaults of its type; it can't be merged into a changed file.
const reviveDraft = (stored: TPassageDto, base: TPassageDto): TPassageDto | null => {
    if (stored.passageId !== base.passageId) return null;
    if (stored.type !== base.type && stored.version !== base.version) return null;
    const filler = new Map(Object.entries(stored.type === base.type ? base : defaultPassage(stored.type, base)));
    const missing = EDITABLE_FIELDS[stored.type].filter(
        (field) => !(field in stored) && !REMOVABLE_FIELDS.includes(field) && filler.has(field)
    );
    return { ...stored, ...Object.fromEntries(missing.map((field) => [field, filler.get(field)])) };
};

export class PassageEditorStore {
    readonly resource: DraftResource<TPassageDto, TPassageDto>;
    private readonly passage: TPassageDto;
    private readonly chapters: ChapterModule;
    mode: TEditorMode;
    stash: Partial<Record<TPassageType, TPassageDto>> = {};
    dropped: TDroppedTargets | null = null;

    constructor({ passage, modules, onSaved, onGone }: TPassageEditorOptions) {
        this.chapters = modules.chapter;
        this.passage = clone(passage);
        this.mode = savedEditorMode(passage);
        this.resource = new DraftResource<TPassageDto, TPassageDto>({
            toDraft: clone,
            sameDraft: (a, b) => Object.keys(passagePatch(a, b)).length === 0,
            parseCurrent: (current) => (isPassageDto(current) ? current : null),
            write: async (base, draft, version) => {
                const result = await writeResult(() =>
                    this.chapters.updatePassage(base.passageId, { version, ...passagePatch(base, draft) })
                );
                if (result.status === 'ok') onSaved?.(result.value);
                return result;
            },
            onGone,
            onReset: () => this.clearStash(),
            persistKey: `passage:${passage.passageId}`,
            reviveDraft,
        });
        this.resource.load(this.passage);
        makeAutoObservable<PassageEditorStore, 'passage' | 'chapters'>(
            this,
            { passage: false, chapters: false, resource: false, stash: observable.ref, dropped: observable.ref },
            { autoBind: true }
        );
    }

    get passageId() {
        return this.passage.passageId;
    }

    get base(): TPassageDto {
        return this.resource.base ?? this.passage;
    }

    get draft(): TPassageDto {
        return this.resource.draft ?? this.base;
    }

    get patch(): TPassagePatch {
        return passagePatch(this.base, this.draft);
    }

    get dirty(): boolean {
        return this.resource.dirty;
    }

    get diagnosticIndex(): TDiagnosticIndex {
        return mapDiagnostics(this.resource.diagnostics, passageFieldPaths(this.draft));
    }

    setMode(mode: TEditorMode) {
        this.mode = mode;
        saveEditorMode(this.passageId, mode);
    }

    changeType(type: TPassageType) {
        const current = this.draft;
        if (current.type === type) return;
        const change = changePassageType(current, type, {
            stashed: this.stash[type],
            pending: this.dropped?.targets,
        });
        this.stash = { ...this.stash, [current.type]: clone(current) };
        this.dropped =
            change.dropped.length > 0 ? { from: this.dropped?.from ?? current.type, targets: change.dropped } : null;
        this.resource.edit(clone(change.draft));
        this.resource.dismissSaveError();
    }

    private clearStash() {
        this.stash = {};
        this.dropped = null;
    }

    edit(mutate: (draft: TPassageDto) => void) {
        const draft = clone(this.draft);
        mutate(draft);
        this.resource.edit(draft);
        this.resource.dismissSaveError();
    }

    save(): Promise<boolean> {
        if (!this.resource.dirty) return Promise.resolve(true);
        return this.resource.save();
    }

    discard() {
        this.resource.discard();
    }

    onExternal(passage: TPassageDto | null) {
        if (passage === null) this.resource.markDeleted();
        else this.resource.external(clone(passage));
    }
}
