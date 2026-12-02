import { makeAutoObservable, toJS } from 'mobx';
import type { TPassageDto, TPassageType, TUpdatePassageBody } from '@story/protocol';
import { deepEqual } from '@story/shared';
import type { TModules } from '../../../app/useModules';
import type { ChapterModule } from '../../../modules/ChapterModule/ChapterModule';
import { writeResult } from '../../../core/http/writeResult';
import { DraftResource } from '../../../core/DraftResource/DraftResource';
import { isPassageDto } from '../../../domain/dtoGuards';
import { mapDiagnostics, passageFieldPaths, type TDiagnosticIndex } from '../../../domain/diagnostics';

const EDITABLE_FIELDS: Record<TPassageType, readonly string[]> = {
    start: ['docComment', 'isReady', 'execute', 'description', 'nextPassageId'],
    screen: ['docComment', 'isReady', 'execute', 'title', 'image', 'body'],
    linear: ['docComment', 'isReady', 'execute', 'title', 'image', 'body', 'nextPassageId'],
    redirect: ['docComment', 'isReady', 'execute', 'body'],
    finish: ['docComment', 'isReady', 'execute', 'nextPassageId'],
};

type TPassagePatch = Omit<TUpdatePassageBody, 'version'>;

type TPassageEditorOptions = {
    passage: TPassageDto;
    modules: Pick<TModules, 'chapter'>;
    onSaved?: (passage: TPassageDto) => void;
    onGone?: () => void;
};

const clone = <T>(value: T): T => structuredClone(toJS(value));

// a removed optional field (`execute`, `nextPassageId`) is sent as `null`
const passagePatch = (base: TPassageDto, draft: TPassageDto): TPassagePatch => {
    const before = new Map(Object.entries(base));
    const after = new Map(Object.entries(draft));
    return Object.fromEntries(
        EDITABLE_FIELDS[base.type]
            .filter((field) => !deepEqual(after.get(field), before.get(field)))
            .map((field) => [field, after.get(field) ?? null])
    );
};

export class PassageEditorStore {
    readonly resource: DraftResource<TPassageDto, TPassageDto>;
    private readonly passage: TPassageDto;
    private readonly chapters: ChapterModule;

    constructor({ passage, modules, onSaved, onGone }: TPassageEditorOptions) {
        this.chapters = modules.chapter;
        this.passage = clone(passage);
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
            persistKey: `passage:${passage.passageId}`,
            reviveDraft: (stored, base) =>
                stored.type === base.type && stored.passageId === base.passageId ? stored : null,
        });
        this.resource.load(this.passage);
        makeAutoObservable<PassageEditorStore, 'passage' | 'chapters'>(
            this,
            { passage: false, chapters: false, resource: false },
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
