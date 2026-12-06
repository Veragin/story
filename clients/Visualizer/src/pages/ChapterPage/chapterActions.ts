import { EMPTY_VERSION, type TChapterDto, type TCreatePassageBody, type TPassageDto } from '@story/protocol';
import type { ChapterModule } from '../../modules/ChapterModule/ChapterModule';
import { errorMessage } from '../../core/http/errorMessage';
import { failureOf, writeResult } from '../../core/http/writeResult';
import { failureText, type TWriteFailure, type TWriteResult } from '../../utils/writeFailure';
import { passageIdPrefix, passageTitle } from '../../domain/passageText';
import { clearEditorMode } from './PassageEditor/editorMode';
import type { TPassageCreator } from './PassageEditor/types';
import type { IChapterActionsHost, TChapterUi, TRemoveCharacterSummary } from './chapterTypes';

type TChapterActionsOptions = {
    host: IChapterActionsHost;
    chapters: ChapterModule;
    ui: TChapterUi;
};

type TFailureReport = {
    error: unknown;
    referencedTitle: string;
    referencedMessage: string;
    failedTitle: string;
    refetch: () => Promise<void>;
};

export const createChapterActions = ({ host, chapters, ui }: TChapterActionsOptions) => {
    const report = async ({
        error,
        referencedTitle,
        referencedMessage,
        failedTitle,
        refetch,
    }: TFailureReport): Promise<TWriteFailure> => {
        const failure = failureOf(error);
        if (failure.status === 'referenced') {
            ui.showReferences({ title: referencedTitle, message: referencedMessage, references: failure.references });
            return failure;
        }
        if (failure.status === 'stale') await refetch();
        await ui.alert(errorMessage(error), failedTitle);
        return failure;
    };

    const addCharacter = (characterId: string, startPassageLocalId?: string): Promise<TWriteResult<TChapterDto>> =>
        writeResult(async () => {
            const chapter = await chapters.addCharacter(host.chapterId, characterId, startPassageLocalId);
            host.setChapter(chapter);
            await host.refetchPassages();
            const start = `${host.chapterId}-${characterId}-${startPassageLocalId || 'intro'}`;
            if (host.passages.some((p) => p.passageId === start)) host.select(start);
            return chapter;
        });

    const removeCharacterSummary = (characterId: string): TRemoveCharacterSummary => {
        const entry = host.chapter?.characters.find((c) => c.characterId === characterId);
        const passageCount = entry?.passageCount ?? 0;
        const name = host.characterName(characterId);
        const chapterTitle = host.chapterTitle;
        const message =
            passageCount === 1
                ? _('Remove %s from %s? This deletes 1 passage.', name, chapterTitle)
                : _('Remove %s from %s? This deletes %d passages.', name, chapterTitle, passageCount);
        return { characterId, name, chapterTitle, passageCount, passageIds: entry?.passageIds ?? [], message };
    };

    const removeCharacter = async (characterId: string): Promise<TWriteResult<TChapterDto>> => {
        const version = host.chapter?.version ?? EMPTY_VERSION;
        let chapter: TChapterDto;
        try {
            chapter = await chapters.removeCharacter(host.chapterId, characterId, version);
        } catch (error) {
            const name = host.characterName(characterId);
            return report({
                error,
                referencedTitle: _('%s is still referenced', name),
                referencedMessage: _('Nothing was deleted. These places still link to passages of %s:', name),
                failedTitle: _('Could not remove %s', name),
                refetch: host.refetchChapter,
            });
        }
        host.setChapter(chapter);
        if (host.editor && host.editor.base.characterId === characterId) host.closeEditor();
        await host.refetchPassages();
        return { status: 'ok', value: chapter };
    };

    const confirmRemoveCharacter = async (characterId: string): Promise<void> => {
        const summary = removeCharacterSummary(characterId);
        const ok = await ui.confirm({
            title: _('Remove %s', summary.name),
            message: summary.message,
            danger: true,
            confirmLabel: _('Remove'),
        });
        if (ok) await removeCharacter(characterId);
    };

    const addPassage = (body: TCreatePassageBody): Promise<TWriteResult<TPassageDto>> =>
        writeResult(async () => {
            const passage = await chapters.createPassage(host.chapterId, body);
            await Promise.all([host.refetchPassages(), host.refetchChapter()]);
            return passage;
        });

    const createPassage = async (body: TCreatePassageBody): Promise<TWriteResult<TPassageDto>> => {
        const result = await addPassage(body);
        if (result.status === 'ok') host.select(result.value.passageId);
        return result;
    };

    const passageCreator = (characterId: string): TPassageCreator => {
        const idPrefix = passageIdPrefix(host.chapterId, characterId);
        return {
            idPrefix,
            characterPassages: host.passages
                .filter((p) => p.characterId === characterId)
                .map((p) => ({ id: p.passageId, label: passageTitle(p) })),
            create: async (localId, { title } = {}) => {
                const result = await addPassage({ characterId, localId, type: 'screen', title });
                if (result.status === 'ok') return true;
                await ui.alert(failureText(result), _('Could not create %s', idPrefix + localId));
                return false;
            },
        };
    };

    const deletePassage = async (passageId: string): Promise<TWriteResult<void>> => {
        const passage = host.passages.find((p) => p.passageId === passageId);
        if (!passage) return { status: 'ok', value: undefined };
        try {
            await chapters.deletePassage(passageId, passage.version);
        } catch (error) {
            return report({
                error,
                referencedTitle: _('%s is still referenced', passageId),
                referencedMessage: _('Nothing was deleted. These places still link to it:'),
                failedTitle: _('Could not delete %s', passageId),
                refetch: host.refetchPassages,
            });
        }
        clearEditorMode(passageId);
        if (host.editor?.passageId === passageId) {
            host.editor.discard();
            host.closeEditor();
        }
        if (host.selectedId === passageId) host.select(null);
        await Promise.all([host.refetchPassages(), host.refetchChapter()]);
        return { status: 'ok', value: undefined };
    };

    const confirmDeletePassage = async (passageId: string | null = host.selectedId): Promise<void> => {
        if (!passageId) return;
        const ok = await ui.confirm({
            title: _('Delete passage'),
            message: _('Delete %s? Its file is removed.', passageId),
            danger: true,
        });
        if (ok) await deletePassage(passageId);
    };

    return {
        addCharacter,
        removeCharacterSummary,
        removeCharacter,
        confirmRemoveCharacter,
        addPassage,
        createPassage,
        passageCreator,
        deletePassage,
        confirmDeletePassage,
    };
};

export type TChapterActions = ReturnType<typeof createChapterActions>;
