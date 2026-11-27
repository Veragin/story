import { isCode, type TEditStoryInfoDto, type TProjectDto, type TStoryListItemDto } from '@story/protocol';
import { displayText } from '../../domain/passageText';
import type { TMockContext } from '../../core/mock/mockContext';
import { clone, fail } from '../../core/mock/mockHelpers';
import type { TChapterMock } from '../ChapterModule/chapterMock';
import type { TEntitiesMock } from '../EntitiesModule/entitiesMock';
import type { TGitMock } from '../GitModule/gitMock';
import type { TStoryApi } from './storyApi';

type TStoryMockOptions = {
    hasLandingImage: () => boolean;
    git: Pick<TGitMock, 'setAuthorEmail'>;
    entities: Pick<TEntitiesMock, 'list'>;
    chapters: Pick<TChapterMock, 'chapters' | 'triggers'>;
};

export type TStoryMock = {
    routes: TStoryApi;
    load: () => void;
    aiFeature: () => boolean;
    listItem: () => TStoryListItemDto;
};

export const MOCK_STORY: TEditStoryInfoDto = {
    access: 'edit',
    id: 'example',
    name: 'Example (mock)',
    author: '',
    description: 'The in-memory sample story of the mock api.',
    mapSize: { width: 40, height: 30 },
    public: true,
    version: 'mock-story',
    hasLandingImage: false,
    email: '',
    aiFeature: true,
};

const named = <T extends { id: string; name: unknown }>(e: T) => ({ id: e.id, name: displayText(e.name, e.id) });

export const createStoryMock = (
    ctx: TMockContext,
    { hasLandingImage, git, entities, chapters }: TStoryMockOptions
): TStoryMock => {
    let story = clone(MOCK_STORY);

    const storyInfo = (): TEditStoryInfoDto => ({ ...story, hasLandingImage: hasLandingImage() });

    const project = (): TProjectDto => ({
        version: `project-${ctx.lastVersion()}`,
        chapters: chapters.chapters().map((c) => ({
            id: c.chapterId,
            name: displayText(c.title, c.chapterId),
            timeRange: c.timeRange,
            characterIds: c.characters.map((ch) => ch.characterId),
            childIds: isCode(c.children)
                ? []
                : c.children.flatMap((child) => (typeof child.chapterId === 'string' ? [child.chapterId] : [])),
            triggerIds: c.triggerIds.filter((t): t is string => typeof t === 'string'),
        })),
        characters: entities.list('characters').map(named),
        npcs: entities.list('npcs').map(named),
        locations: entities.list('locations').map(named),
        items: entities.list('items').map((e) => ({ ...named(e), type: e.type })),
        triggers: chapters.triggers().map((t) => ({
            id: t.triggerId,
            name: displayText(t.name, t.triggerId),
            chapterId: t.chapterId,
        })),
    });

    const routes: TStoryApi = {
        getStoryInfo: () => ctx.reply(storyInfo),
        updateStoryInfo: (_params, body) =>
            ctx.write('updateStoryInfo', () => {
                if (body.version !== story.version) {
                    fail(409, { error: 'stale', message: 'Changed meanwhile', current: storyInfo() });
                }
                const email = body.email?.trim() ?? story.email;
                if (email !== story.email && email !== '') git.setAuthorEmail(email);
                story = {
                    ...story,
                    name: body.name ?? story.name,
                    author: body.author ?? story.author,
                    description: body.description ?? story.description,
                    public: body.public ?? story.public,
                    email,
                    version: ctx.nextVersion(),
                };
                return storyInfo();
            }),
        getProject: () => ctx.reply(project),
    };

    return {
        routes,
        load: () => {
            story = clone(MOCK_STORY);
        },
        aiFeature: () => story.aiFeature,
        listItem: () => {
            const { id, name, author, description, mapSize } = story;
            return { id, name, author, description, mapSize, public: story.public, unlocked: true };
        },
    };
};
