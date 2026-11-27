import type { TChapterDto, TChapterLayoutDto, TPassageDto } from '@story/protocol';
import type { TModules } from '../../app/useModules';
import type { TStoreUi } from '../../shell/storeUi';
import type { PassageEditorStore } from './PassageEditor/PassageEditorStore';

export type TChapterUi = Pick<TStoreUi, 'confirm' | 'alert' | 'showReferences'>;

export type TChapterGraphOptions = {
    chapterId: string;
    modules: Pick<TModules, 'chapter' | 'story' | 'events'>;
    ui: TChapterUi;
    saveDelayMs?: number;
};

export type TChapterCharacter = { id: string; name: string; passageCount: number; passageIds: string[] };

export type TRemoveCharacterSummary = {
    characterId: string;
    name: string;
    chapterTitle: string;
    passageCount: number;
    passageIds: string[];
    message: string;
};

export interface IChapterLayoutHost {
    readonly chapterId: string;
    readonly layout: TChapterLayoutDto | null;
    readonly passages: TPassageDto[];
    applyLayout(layout: TChapterLayoutDto): void;
}

export interface IChapterActionsHost {
    readonly chapterId: string;
    readonly chapter: TChapterDto | null;
    readonly chapterTitle: string;
    readonly passages: TPassageDto[];
    readonly selectedId: string | null;
    readonly editor: PassageEditorStore | null;
    characterName(characterId: string): string;
    setChapter(chapter: TChapterDto): void;
    select(passageId: string | null): void;
    closeEditor(): void;
    refetchChapter(): Promise<void>;
    refetchPassages(): Promise<void>;
}

export const LAYOUT_SAVE_MS = 500;
export const LAYOUT_STALE_RETRIES = 1;
export const CAMERA_SAVE_MS = 250;

export const CHAPTER_UI_KEYS = {
    camera: (chapterId: string) => `chapter:${chapterId}:camera`,
    selected: (chapterId: string) => `chapter:${chapterId}:selected`,
    editor: (chapterId: string) => `chapter:${chapterId}:editor`,
};
