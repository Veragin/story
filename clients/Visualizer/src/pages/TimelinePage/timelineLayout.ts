import type { TChapterDto, TProjectDto, TTimelineLayoutDto, TTriggerDto } from '@story/protocol';
import { parseRange, parseTime } from './canvas/timeScale';
import { DEFAULT_ROW_HEIGHT, type TTimelineConnection, type TTimelineUnplaced } from './timelineTypes';

type TChapters = ReadonlyMap<string, TChapterDto>;

export const orderedChapterIds = (project: TProjectDto | null, chapters: TChapters): string[] => {
    const order = project?.chapters.map((c) => c.id) ?? [];
    const known = order.filter((id) => chapters.has(id));
    const rest = [...chapters.keys()].filter((id) => !order.includes(id));
    return [...known, ...rest];
};

export const chapterY = (layout: TTimelineLayoutDto | null, chapterIds: string[], chapterId: string): number => {
    const saved = layout?.chapters[chapterId]?.y;
    if (typeof saved === 'number' && Number.isFinite(saved)) return saved;
    return Math.max(0, chapterIds.indexOf(chapterId)) * DEFAULT_ROW_HEIGHT;
};

export const withChapterYs = (
    layout: TTimelineLayoutDto | null,
    ys: ReadonlyMap<string, number>
): TTimelineLayoutDto => ({
    version: layout?.version ?? '',
    triggers: layout?.triggers ?? {},
    chapters: { ...(layout?.chapters ?? {}), ...Object.fromEntries([...ys].map(([id, y]) => [id, { y }])) },
});

export const chapterCharacterIds = (project: TProjectDto | null, chapters: TChapters, chapterId: string): string[] => {
    const dto = chapters.get(chapterId);
    if (dto) return dto.characters.map((c) => c.characterId);
    return project?.chapters.find((c) => c.id === chapterId)?.characterIds ?? [];
};

export const chapterConnections = (chapters: TChapters): TTimelineConnection[] => {
    const out: TTimelineConnection[] = [];
    for (const [id, dto] of chapters) {
        if (!Array.isArray(dto.children)) continue;
        for (const child of dto.children) {
            if (typeof child.chapterId === 'string' && chapters.has(child.chapterId)) {
                out.push({ from: id, to: child.chapterId });
            }
        }
    }
    return out;
};

export const parentChapterIds = (connections: TTimelineConnection[], chapterId: string): string[] => [
    ...new Set(connections.filter((c) => c.to === chapterId).map((c) => c.from)),
];

export const unplacedItems = (chapters: TChapters, triggers: ReadonlyMap<string, TTriggerDto>): TTimelineUnplaced => ({
    chapters: [...chapters].filter(([, dto]) => parseRange(dto.timeRange) === null).map(([id]) => id),
    triggers: [...triggers].filter(([, dto]) => parseTime(dto.time) === null).map(([id]) => id),
});
