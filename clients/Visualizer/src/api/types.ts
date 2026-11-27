import type {
    TAddChapterCharacterBody,
    TAiDto,
    TAiResumeDto,
    TAiSendMessageDto,
    TAiSessionDto,
    TChapterDto,
    TChapterLayoutDto,
    TChapterPassagesDto,
    TCreateChapterBody,
    TCreatePassageBody,
    TCreateTriggerBody,
    TDeleteMapBody,
    TEditStoryInfoDto,
    TEngineSection,
    TEngineSectionDto,
    TGenerateImageBody,
    TGenerateImageResult,
    THealthDto,
    TImageDto,
    TImageOwner,
    TMapDto,
    TOkDto,
    TPassageDto,
    TProjectDto,
    TSourceDto,
    TSourceOwner,
    TStoryAccessDto,
    TStoryInfoDto,
    TTimelineLayoutDto,
    TTriggerDto,
    TUpdateChapterBody,
    TUpdateChapterLayoutBody,
    TUpdateEngineSectionBody,
    TUpdateMapBody,
    TUpdatePassageBody,
    TUpdateSourceBody,
    TUpdateStoryBody,
    TUpdateTimelineLayoutBody,
    TUpdateTriggerBody,
    TUploadImageBody,
    TVersionedBody,
} from '@story/protocol';
import type { TAiEventListener, TAiEventsConnection } from './aiEvents';

export type TStoryImageFile = {
    /** Relative to the story folder, `/`-separated. */
    file: string;
    url: string;
};

export type TVisualizerApi = {
    health(): Promise<THealthDto>;
    login(password: string): Promise<void>;
    getStoryInfo(): Promise<TStoryInfoDto>;
    updateStoryInfo(body: TUpdateStoryBody): Promise<TEditStoryInfoDto>;
    requestPasswordReset(email: string): Promise<void>;
    getStoryAccess(): Promise<TStoryAccessDto>;
    getProject(): Promise<TProjectDto>;

    createChapter(body: TCreateChapterBody): Promise<TChapterDto>;
    getChapter(chapterId: string): Promise<TChapterDto>;
    updateChapter(chapterId: string, body: TUpdateChapterBody): Promise<TChapterDto>;
    deleteChapter(chapterId: string, body: TVersionedBody): Promise<TOkDto>;
    addChapterCharacter(chapterId: string, body: TAddChapterCharacterBody): Promise<TChapterDto>;
    removeChapterCharacter(chapterId: string, characterId: string, body: TVersionedBody): Promise<TChapterDto>;

    listChapterPassages(chapterId: string): Promise<TChapterPassagesDto>;
    createPassage(chapterId: string, body: TCreatePassageBody): Promise<TPassageDto>;
    getPassage(passageId: string): Promise<TPassageDto>;
    updatePassage(passageId: string, body: TUpdatePassageBody): Promise<TPassageDto>;
    deletePassage(passageId: string, body: TVersionedBody): Promise<TOkDto>;

    createTrigger(chapterId: string, body: TCreateTriggerBody): Promise<TTriggerDto>;
    getTrigger(triggerId: string): Promise<TTriggerDto>;
    updateTrigger(triggerId: string, body: TUpdateTriggerBody): Promise<TTriggerDto>;
    deleteTrigger(triggerId: string, body: TVersionedBody): Promise<TOkDto>;

    getSource(owner: TSourceOwner, id: string): Promise<TSourceDto>;
    updateSource(owner: TSourceOwner, id: string, body: TUpdateSourceBody): Promise<TSourceDto>;

    getEngineSection(section: TEngineSection): Promise<TEngineSectionDto>;
    updateEngineSection(section: TEngineSection, body: TUpdateEngineSectionBody): Promise<TEngineSectionDto>;

    getImage(owner: TImageOwner, id: string): Promise<TImageDto>;
    uploadImage(owner: TImageOwner, id: string, body: TUploadImageBody): Promise<TImageDto>;
    deleteImage(owner: TImageOwner, id: string, body: TVersionedBody): Promise<TImageDto>;
    generateImage(owner: TImageOwner, id: string, body: TGenerateImageBody): Promise<TGenerateImageResult>;
    listImageFiles(): Promise<TStoryImageFile[]>;

    getMap(mapId: string): Promise<TMapDto>;
    updateMap(mapId: string, body: TUpdateMapBody): Promise<TMapDto>;
    deleteMap(mapId: string, body: TDeleteMapBody): Promise<TOkDto>;

    getTimelineLayout(): Promise<TTimelineLayoutDto>;
    updateTimelineLayout(body: TUpdateTimelineLayoutBody): Promise<TTimelineLayoutDto>;
    getChapterLayout(chapterId: string): Promise<TChapterLayoutDto>;
    updateChapterLayout(chapterId: string, body: TUpdateChapterLayoutBody): Promise<TChapterLayoutDto>;

    getAi(): Promise<TAiDto>;
    aiEvents(onEvent: TAiEventListener): TAiEventsConnection;
    sendAiMessage(body: TAiSendMessageDto): Promise<TOkDto>;
    interruptAi(): Promise<TOkDto>;
    listAiSessions(): Promise<TAiSessionDto[]>;
    resumeAi(body: TAiResumeDto): Promise<TOkDto>;
    clearAi(): Promise<TOkDto>;
};
