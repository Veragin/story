import type {
    TChapterDto,
    TChapterLayoutDto,
    TChapterPassagesDto,
    TCreateChapterBody,
    TCreatePassageBody,
    TCreateTriggerBody,
    TPassageDto,
    TTimelineLayoutDto,
    TTriggerDto,
    TUpdateChapterBody,
    TUpdateChapterLayoutBody,
    TUpdatePassageBody,
    TUpdateTimelineLayoutBody,
    TUpdateTriggerBody,
    TVersion,
} from '@story/protocol';
import type { StoryEvents } from '../../core/events/StoryEvents';
import type { TEventFilter, TEventListener } from '../../core/events/eventFilter';
import { isStaleError } from '../../core/http/staleConflict';
import { isChapterDto, isChapterLayoutDto, isPassageDto, isTriggerDto } from '../../domain/dtoGuards';
import type { TChapterApi } from './chapterApi';

type TChapterEventKind = 'chapter' | 'passage' | 'trigger' | 'layout';

export type TChapterEventFilter = Omit<TEventFilter, 'kind'> & { kind: TChapterEventKind };

// current: null when the resource was deleted
export type TStale<T> = { current: T | null };

type TChapterModuleOptions = {
    api: TChapterApi;
    events?: StoryEvents;
};

const staleOf =
    <T>(isCurrent: (value: unknown) => value is T) =>
    (e: unknown): TStale<T> | null =>
        isStaleError(e, isCurrent) ? { current: e.current } : null;

export class ChapterModule {
    private readonly api: TChapterApi;
    private readonly events?: StoryEvents;

    constructor({ api, events }: TChapterModuleOptions) {
        this.api = api;
        this.events = events;
    }

    getChapter = (chapterId: string): Promise<TChapterDto> => this.api.getChapter({ chapterId });

    createChapter = (body: TCreateChapterBody): Promise<TChapterDto> => this.api.createChapter({}, body);

    updateChapter = (chapterId: string, body: TUpdateChapterBody): Promise<TChapterDto> =>
        this.api.updateChapter({ chapterId }, body);

    deleteChapter = async (chapterId: string, version: TVersion): Promise<void> => {
        await this.api.deleteChapter({ chapterId }, { version });
    };

    addCharacter = (chapterId: string, characterId: string, startPassageLocalId?: string): Promise<TChapterDto> =>
        this.api.addChapterCharacter(
            { chapterId },
            { characterId, ...(startPassageLocalId ? { startPassageLocalId } : {}) }
        );

    removeCharacter = (chapterId: string, characterId: string, version: TVersion): Promise<TChapterDto> =>
        this.api.removeChapterCharacter({ chapterId, characterId }, { version });

    listPassages = (chapterId: string): Promise<TChapterPassagesDto> => this.api.listChapterPassages({ chapterId });

    getPassage = (passageId: string): Promise<TPassageDto> => this.api.getPassage({ passageId });

    createPassage = (chapterId: string, body: TCreatePassageBody): Promise<TPassageDto> =>
        this.api.createPassage({ chapterId }, body);

    updatePassage = (passageId: string, body: TUpdatePassageBody): Promise<TPassageDto> =>
        this.api.updatePassage({ passageId }, body);

    deletePassage = async (passageId: string, version: TVersion): Promise<void> => {
        await this.api.deletePassage({ passageId }, { version });
    };

    getTrigger = (triggerId: string): Promise<TTriggerDto> => this.api.getTrigger({ triggerId });

    createTrigger = (chapterId: string, body: TCreateTriggerBody): Promise<TTriggerDto> =>
        this.api.createTrigger({ chapterId }, body);

    updateTrigger = (triggerId: string, body: TUpdateTriggerBody): Promise<TTriggerDto> =>
        this.api.updateTrigger({ triggerId }, body);

    deleteTrigger = async (triggerId: string, version: TVersion): Promise<void> => {
        await this.api.deleteTrigger({ triggerId }, { version });
    };

    getTimelineLayout = (): Promise<TTimelineLayoutDto> => this.api.getTimelineLayout({});

    saveTimelineLayout = (body: TUpdateTimelineLayoutBody): Promise<TTimelineLayoutDto> =>
        this.api.updateTimelineLayout({}, body);

    getChapterLayout = (chapterId: string): Promise<TChapterLayoutDto> => this.api.getChapterLayout({ chapterId });

    saveChapterLayout = (chapterId: string, body: TUpdateChapterLayoutBody): Promise<TChapterLayoutDto> =>
        this.api.updateChapterLayout({ chapterId }, body);

    watch = (filter: TChapterEventFilter | TChapterEventKind, listener: TEventListener): (() => void) =>
        this.events?.subscribe(filter, listener) ?? (() => {});

    staleChapter = staleOf(isChapterDto);
    stalePassage = staleOf(isPassageDto);
    staleTrigger = staleOf(isTriggerDto);
    staleChapterLayout = staleOf(isChapterLayoutDto);
}
