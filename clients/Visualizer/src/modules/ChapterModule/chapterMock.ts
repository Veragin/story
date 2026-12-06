import type {
    TChapterDto,
    TChapterLayoutDto,
    TChapterLayoutFile,
    TChapterPassagesDto,
    TPassageDto,
    TPassageType,
    TTimelineLayoutDto,
    TTimelineLayoutFile,
    TTriggerDto,
    TVersion,
} from '@story/protocol';
import { extractEdges } from '../../domain/passageText';
import { isPassageDto } from '../../domain/dtoGuards';
import type { TMockContext } from '../../core/mock/mockContext';
import { clone, fail, notFound, type TSeed } from '../../core/mock/mockHelpers';
import type { TEntitiesMock } from '../EntitiesModule/entitiesMock';
import type { TMockHolder } from '../StructureModule/mockInstances';
import type { TChapterApi } from './chapterApi';

export type TChapterSeed = {
    chapters: TSeed<TChapterDto>[];
    passages: TSeed<TPassageDto>[];
    triggers: TSeed<TTriggerDto>[];
    timelineLayout: TTimelineLayoutFile | null;
    chapterLayouts: Record<string, TChapterLayoutFile>;
};

const TYPE_FIELDS: readonly string[] = ['title', 'image', 'body', 'description', 'nextPassageId'];

// a new type drops the fields of the old one, as the server rewrites the passage
const keptOnTypeChange = (current: TPassageDto, type: TPassageType | undefined): Partial<TPassageDto> =>
    type === undefined || type === current.type
        ? current
        : Object.fromEntries(Object.entries(current).filter(([key]) => !TYPE_FIELDS.includes(key)));

type TChapterMockOptions = {
    entities: Pick<TEntitiesMock, 'find'>;
};

export type TChapterMock = {
    routes: TChapterApi;
    load: (seed: TChapterSeed) => void;
    chapter: (chapterId: string) => TChapterDto;
    passage: (passageId: string) => TPassageDto;
    chapters: () => TChapterDto[];
    triggers: () => TTriggerDto[];
    ids: () => string[];
    holders: () => TMockHolder[];
    bump: (kind: 'chapter' | 'passage' | 'trigger', id: string) => TVersion | null;
};

export const createChapterMock = (ctx: TMockContext, { entities }: TChapterMockOptions): TChapterMock => {
    const { nextVersion, emit, reply, write, checkVersion } = ctx;

    let chapters = new Map<string, TChapterDto>();
    let passages = new Map<string, TPassageDto>();
    let triggers = new Map<string, TTriggerDto>();
    let timelineLayout: TTimelineLayoutDto = { chapters: {}, triggers: {}, version: '' };
    let chapterLayouts = new Map<string, TChapterLayoutDto>();

    const get = <T>(map: Map<string, T>, id: string, what: string): T => map.get(id) ?? notFound(`${what} "${id}"`);
    const chapterOf = (chapterId: string) => get(chapters, chapterId, 'chapter');
    const passageOf = (passageId: string) => get(passages, passageId, 'passage');
    const triggerOf = (triggerId: string) => get(triggers, triggerId, 'trigger');

    const refreshDerived = () => {
        for (const chapter of chapters.values()) {
            const byCharacter = new Map<string, string[]>(chapter.characters.map((c) => [c.characterId, []]));
            for (const p of passages.values()) {
                if (p.chapterId !== chapter.chapterId) continue;
                byCharacter.set(p.characterId, [...(byCharacter.get(p.characterId) ?? []), p.passageId]);
            }
            chapter.characters = [...byCharacter.entries()]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([characterId, ids]) => ({ characterId, passageCount: ids.length, passageIds: ids.sort() }));
        }
    };

    const references = (passageIds: Set<string>) =>
        extractEdges([...passages.values()])
            .filter((e) => passageIds.has(e.to) && !passageIds.has(e.from))
            .map((e) => ({ file: passages.get(e.from)?.file ?? '', line: 1, passageId: e.from }));

    const failIfReferenced = (passageIds: Set<string>) => {
        const refs = references(passageIds);
        if (refs.length > 0) fail(409, { error: 'referenced', references: refs });
    };

    const holder = (c: TChapterDto): TMockHolder => ({
        typeName: 'TChapter',
        file: c.file,
        resource: { kind: 'chapter', id: c.chapterId },
        path: '',
        values: typeof c.location === 'string' ? { location: c.location } : {},
        write: ({ location }) => {
            if (typeof location !== 'string') return;
            const next = { ...c, location, version: nextVersion() };
            chapters.set(c.chapterId, next);
            emit({ kind: 'chapter', id: c.chapterId, version: next.version, op: 'updated', chapterId: c.chapterId });
        },
    });

    const routes: TChapterApi = {
        createChapter: (_params, body) =>
            write('createChapter', () => {
                if (chapters.has(body.chapterId))
                    fail(409, { error: 'exists', message: `Chapter "${body.chapterId}" exists` });
                const chapter: TChapterDto = {
                    chapterId: body.chapterId,
                    version: nextVersion(),
                    file: `data/chapters/${body.chapterId}/${body.chapterId}.chapter.ts`,
                    exportName: `${body.chapterId}Chapter`,
                    docComment: '',
                    title: body.title,
                    description: body.description ?? '',
                    timeRange: body.timeRange,
                    location: body.location,
                    children: [],
                    triggerIds: [],
                    init: {},
                    characters: [],
                };
                chapters.set(chapter.chapterId, chapter);
                emit({ kind: 'chapter', id: chapter.chapterId, version: chapter.version, op: 'created' });
                return chapter;
            }),
        getChapter: ({ chapterId }) => reply(() => chapterOf(chapterId)),
        updateChapter: ({ chapterId }, { version, ...patch }) =>
            write('updateChapter', () => {
                const current = chapterOf(chapterId);
                checkVersion(current, version);
                const next: TChapterDto = {
                    ...current,
                    ...patch,
                    characters: current.characters,
                    version: nextVersion(),
                };
                chapters.set(chapterId, next);
                emit({ kind: 'chapter', id: chapterId, version: next.version, op: 'updated', chapterId });
                return next;
            }),
        deleteChapter: ({ chapterId }, { version }) =>
            write('deleteChapter', () => {
                const current = chapterOf(chapterId);
                checkVersion(current, version);
                const own = new Set(current.characters.flatMap((c) => c.passageIds));
                failIfReferenced(own);
                chapters.delete(chapterId);
                for (const id of own) passages.delete(id);
                emit({ kind: 'chapter', id: chapterId, version: null, op: 'deleted', chapterId });
                return { ok: true as const };
            }),
        addChapterCharacter: ({ chapterId }, { characterId, startPassageLocalId = 'intro' }) =>
            write('addChapterCharacter', () => {
                const chapter = chapterOf(chapterId);
                if (!entities.find('characters', characterId)) notFound(`character "${characterId}"`);
                if (chapter.characters.some((c) => c.characterId === characterId)) {
                    fail(409, { error: 'exists', message: `${characterId} is already in ${chapterId}` });
                }
                const passageId = `${chapterId}-${characterId}-${startPassageLocalId}`;
                passages.set(passageId, {
                    passageId,
                    chapterId,
                    characterId,
                    localId: startPassageLocalId,
                    file: `data/chapters/${chapterId}/${characterId}.passages/${startPassageLocalId}.ts`,
                    exportName: `${startPassageLocalId}Passage`,
                    params: [],
                    docComment: '',
                    isReady: false,
                    split: false,
                    version: nextVersion(),
                    type: 'screen',
                    title: startPassageLocalId,
                    image: '',
                    body: [{ condition: { code: 'true' }, text: '', links: [] }],
                });
                chapter.characters.push({ characterId, passageCount: 0, passageIds: [] });
                chapter.version = nextVersion();
                refreshDerived();
                emit({ kind: 'chapter', id: chapterId, version: chapter.version, op: 'updated', chapterId });
                return chapter;
            }),
        removeChapterCharacter: ({ chapterId, characterId }, { version }) =>
            write('removeChapterCharacter', () => {
                const chapter = chapterOf(chapterId);
                checkVersion(chapter, version);
                const entry =
                    chapter.characters.find((c) => c.characterId === characterId) ??
                    notFound(`character "${characterId}" in chapter "${chapterId}"`);
                const own = new Set(entry.passageIds);
                failIfReferenced(own);
                for (const id of own) passages.delete(id);
                chapter.characters = chapter.characters.filter((c) => c.characterId !== characterId);
                chapter.version = nextVersion();
                emit({ kind: 'chapter', id: chapterId, version: chapter.version, op: 'updated', chapterId });
                return chapter;
            }),

        listChapterPassages: ({ chapterId }) =>
            reply((): TChapterPassagesDto => {
                chapterOf(chapterId);
                const list = [...passages.values()].filter((p) => p.chapterId === chapterId);
                return { chapterId, passages: list, edges: extractEdges(list, new Set(passages.keys())) };
            }),
        createPassage: ({ chapterId }, { characterId, localId, type, title }) =>
            write('createPassage', () => {
                const chapter = chapterOf(chapterId);
                if (!chapter.characters.some((c) => c.characterId === characterId)) {
                    fail(400, {
                        error: 'bad_request',
                        message: `${characterId} is not in ${chapterId}; add the character first`,
                    });
                }
                if (localId.includes('-'))
                    fail(400, { error: 'bad_request', message: 'Passage ids must not contain "-"' });
                const passageId = `${chapterId}-${characterId}-${localId}`;
                if (passages.has(passageId)) fail(409, { error: 'exists', message: `Passage "${passageId}" exists` });
                const base = {
                    passageId,
                    chapterId,
                    characterId,
                    localId,
                    file: `data/chapters/${chapterId}/${characterId}.passages/${localId}.ts`,
                    exportName: `${localId}Passage`,
                    params: [],
                    docComment: '',
                    isReady: false,
                    split: false,
                    version: nextVersion(),
                };
                const passage: TPassageDto =
                    type === 'screen'
                        ? {
                              ...base,
                              type,
                              title: title ?? localId,
                              image: '',
                              body: [{ condition: { code: 'true' }, text: '', links: [] }],
                          }
                        : type === 'linear'
                          ? { ...base, type, title: title ?? localId, image: '', body: '' }
                          : type === 'start'
                            ? { ...base, type, description: title ?? '' }
                            : type === 'redirect'
                              ? { ...base, type, body: [] }
                              : { ...base, type, nextPassageId: '' };
                passages.set(passageId, passage);
                refreshDerived();
                emit({ kind: 'passage', id: passageId, version: passage.version, op: 'created', chapterId });
                return passage;
            }),
        getPassage: ({ passageId }) => reply(() => passageOf(passageId)),
        updatePassage: ({ passageId }, { version, ...patch }) =>
            write('updatePassage', () => {
                const current = passageOf(passageId);
                checkVersion(current, version);
                // `null` removes an optional field (`execute`, `nextPassageId`), as on the server
                const next = Object.fromEntries(
                    Object.entries({
                        ...keptOnTypeChange(current, patch.type),
                        ...patch,
                        version: nextVersion(),
                    }).filter(([, v]) => v !== null)
                );
                if (!isPassageDto(next)) return fail(400, { error: 'bad_request', message: 'Not a passage' });
                passages.set(passageId, next);
                emit({
                    kind: 'passage',
                    id: passageId,
                    version: next.version,
                    op: 'updated',
                    chapterId: next.chapterId,
                });
                return next;
            }),
        deletePassage: ({ passageId }, { version }) =>
            write('deletePassage', () => {
                const current = passageOf(passageId);
                checkVersion(current, version);
                failIfReferenced(new Set([passageId]));
                passages.delete(passageId);
                refreshDerived();
                emit({ kind: 'passage', id: passageId, version: null, op: 'deleted', chapterId: current.chapterId });
                return { ok: true as const };
            }),

        createTrigger: ({ chapterId }, body) =>
            write('createTrigger', () => {
                const chapter = chapterOf(chapterId);
                if (triggers.has(body.triggerId))
                    fail(409, { error: 'exists', message: `Trigger "${body.triggerId}" exists` });
                const trigger: TTriggerDto = {
                    triggerId: body.triggerId,
                    chapterId,
                    file: `data/chapters/${chapterId}/triggers.ts`,
                    exportName: `${body.triggerId}Trigger`,
                    version: nextVersion(),
                    name: body.name,
                    description: body.description ?? '',
                    time: body.time,
                    condition: { code: '() => true' },
                    action: { code: '() => {}' },
                };
                triggers.set(trigger.triggerId, trigger);
                chapter.triggerIds.push(trigger.triggerId);
                chapter.version = nextVersion();
                emit({ kind: 'trigger', id: trigger.triggerId, version: trigger.version, op: 'created', chapterId });
                return trigger;
            }),
        getTrigger: ({ triggerId }) => reply(() => triggerOf(triggerId)),
        updateTrigger: ({ triggerId }, { version, ...patch }) =>
            write('updateTrigger', () => {
                const current = triggerOf(triggerId);
                checkVersion(current, version);
                const next = { ...current, ...patch, version: nextVersion() };
                triggers.set(triggerId, next);
                emit({
                    kind: 'trigger',
                    id: triggerId,
                    version: next.version,
                    op: 'updated',
                    chapterId: next.chapterId,
                });
                return next;
            }),
        deleteTrigger: ({ triggerId }, { version }) =>
            write('deleteTrigger', () => {
                const current = triggerOf(triggerId);
                checkVersion(current, version);
                triggers.delete(triggerId);
                const chapter = chapters.get(current.chapterId);
                if (chapter) {
                    chapter.triggerIds = chapter.triggerIds.filter((t) => t !== triggerId);
                    chapter.version = nextVersion();
                }
                emit({ kind: 'trigger', id: triggerId, version: null, op: 'deleted', chapterId: current.chapterId });
                return { ok: true as const };
            }),

        getTimelineLayout: () => reply(() => timelineLayout),
        updateTimelineLayout: (_params, { version, ...file }) =>
            write('updateTimelineLayout', () => {
                checkVersion(timelineLayout, version);
                timelineLayout = { ...file, version: nextVersion() };
                emit({ kind: 'layout', id: 'timeline', version: timelineLayout.version, op: 'updated' });
                return timelineLayout;
            }),
        getChapterLayout: ({ chapterId }) =>
            reply(() => {
                chapterOf(chapterId);
                return chapterLayouts.get(chapterId) ?? { chapterId, passages: {}, version: '' };
            }),
        updateChapterLayout: ({ chapterId }, { version, ...file }) =>
            write('updateChapterLayout', () => {
                chapterOf(chapterId);
                checkVersion(chapterLayouts.get(chapterId), version);
                const next: TChapterLayoutDto = { ...file, chapterId, version: nextVersion() };
                chapterLayouts.set(chapterId, next);
                emit({ kind: 'layout', id: `chapters/${chapterId}`, version: next.version, op: 'updated', chapterId });
                return next;
            }),
    };

    const load = (seed: TChapterSeed) => {
        const withVersion = <T>(x: T) => ({ ...clone(x), version: nextVersion() });
        chapters = new Map(seed.chapters.map((c) => [c.chapterId, withVersion(c)]));
        passages = new Map(seed.passages.map((p) => [p.passageId, withVersion(p)]));
        triggers = new Map(seed.triggers.map((t) => [t.triggerId, withVersion(t)]));
        timelineLayout = seed.timelineLayout
            ? withVersion(seed.timelineLayout)
            : { chapters: {}, triggers: {}, version: '' };
        chapterLayouts = new Map(
            Object.entries(seed.chapterLayouts).map(([id, l]) => [id, { ...withVersion(l), chapterId: id }])
        );
        refreshDerived();
    };

    const bump = (kind: 'chapter' | 'passage' | 'trigger', id: string): TVersion | null => {
        const resource =
            kind === 'chapter' ? chapters.get(id) : kind === 'passage' ? passages.get(id) : triggers.get(id);
        if (!resource) return null;
        resource.version = nextVersion();
        return resource.version;
    };

    return {
        routes,
        load,
        chapter: chapterOf,
        passage: passageOf,
        chapters: () => [...chapters.values()],
        triggers: () => [...triggers.values()],
        ids: () => [...chapters.keys()],
        holders: () => [...chapters.values()].map(holder),
        bump,
    };
};
