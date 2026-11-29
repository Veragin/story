import type { ObservableMap } from 'mobx';
import type { TChapterDto, TTimelineLayoutDto, TTriggerDto } from '@story/protocol';
import type { TModules } from '../../app/useModules';
import type { TStoreUi } from '../../shell/storeUi';
import { DEFAULT_PX_PER_SECOND } from './canvas/timeScale';

export type TTimelineItemKind = 'chapter' | 'trigger';

export type TTimelineSelection = { kind: TTimelineItemKind; id: string } | null;

export type TTimelineCamera = { x: number; y: number };

export type TTimeRange = { start: number; end: number };

export type TTimelineConnection = { from: string; to: string };

export type TTimelineUnplaced = { chapters: string[]; triggers: string[] };

export type TTimelineUi = Pick<TStoreUi, 'confirm' | 'notify' | 'showReferences'>;

export type TTimelineStoreOptions = {
    modules: Pick<TModules, 'chapter' | 'story' | 'events'>;
    ui: TTimelineUi;
    openChapter: (chapterId: string) => void;
};

export type TTimelineToggles = {
    showConnections: boolean;
    showTriggers: boolean;
    characterId: string | null;
    pps: number;
};

export interface ITimelineEditsHost {
    readonly chapters: ObservableMap<string, TChapterDto>;
    readonly triggers: ObservableMap<string, TTriggerDto>;
    readonly layout: TTimelineLayoutDto | null;
    setLayout(layout: TTimelineLayoutDto): void;
    refetchLayout(): Promise<void>;
    chapterRange(chapterId: string): TTimeRange | null;
    chapterY(chapterId: string): number;
    triggerTime(triggerId: string): number | null;
    removeChapter(chapterId: string): void;
    removeTrigger(triggerId: string): void;
    bumpRevision(): void;
}

export const CHAPTER_HEIGHT = 50;
export const STRIP_HEIGHT = 96;
export const TRIGGER_DOT_OFFSET = 34;
export const DEFAULT_ROW_HEIGHT = 70;
export const CAMERA_SAVE_MS = 200;
export const LAYOUT_STALE_RETRIES = 1;

export const UI_KEYS = {
    camera: 'timeline:camera',
    toggles: 'timeline:toggles',
    selected: 'timeline:selected',
} as const;

export const DEFAULT_TOGGLES: TTimelineToggles = {
    showConnections: true,
    showTriggers: true,
    characterId: null,
    pps: DEFAULT_PX_PER_SECOND,
};
