import { STORY_LANDING_IMAGE_ID, type TChangeEvent } from '@story/protocol';
import { createMockContext } from '../core/mock/mockContext';
import type { TMockHolder } from '../modules/StructureModule/mockInstances';
import { createStructureMock, type TStructureSeed } from '../modules/StructureModule/structureMock';
import { createStructureSeed } from '../modules/StructureModule/structureSeed';
import type { StoryEvents } from '../core/events/StoryEvents';
import type { TModuleApis } from './modules';
import { createGitMock, type TMockRemoteCommit } from '../modules/GitModule/gitMock';
import { createEntitiesMock, type TEntitiesSeed } from '../modules/EntitiesModule/entitiesMock';
import { createEntitiesSeed } from '../modules/EntitiesModule/entitiesSeed';
import { createAiMock } from '../modules/AiModule/aiMock';
import { createEngineMock, type TEngineSeed } from '../modules/EngineModule/engineMock';
import { createEngineSeed } from '../modules/EngineModule/engineSeed';
import { createSourceMock } from '../modules/SourceModule/sourceMock';
import { createImageMock } from '../modules/ImageModule/imageMock';
import { createMapMock, type TMapSeed } from '../modules/MapModule/mapMock';
import { createMapSeed } from '../modules/MapModule/mapSeed';
import { createChapterMock, type TChapterSeed } from '../modules/ChapterModule/chapterMock';
import { createChapterSeed } from '../modules/ChapterModule/chapterSeed';
import { createAuthMock } from '../modules/AuthModule/authMock';
import type { TAuthApi } from '../modules/AuthModule/authApi';
import { createStoryMock, MOCK_STORY } from '../modules/StoryModule/storyMock';

export type TMockSeed = TStructureSeed & TEntitiesSeed & TEngineSeed & TMapSeed & TChapterSeed;

// hand-written copy: the client must not import `@story/data` at runtime
export const createMockSeed = (): TMockSeed => ({
    ...createStructureSeed(),
    ...createEntitiesSeed(),
    ...createEngineSeed(),
    ...createMapSeed(),
    ...createChapterSeed(),
});

export type TMockBackendOptions = {
    seed?: TMockSeed;
    events?: StoryEvents;
    latencyMs?: number;
    gitAvailable?: boolean;
    aiAvailable?: boolean;
    aiCredits?: number;
    aiStepMs?: number;
    aiImageGeneration?: boolean;
};

export type TMockBackend = {
    apis: TModuleApis & { auth: TAuthApi };
    simulateExternalChange(kind: TChangeEvent['kind'], id: string): void;
    simulateRemoteGitCommit(commit?: TMockRemoteCommit): void;
    reset(): void;
};

export const createMockBackend = ({
    seed,
    events,
    latencyMs = 0,
    gitAvailable = true,
    aiAvailable = true,
    aiCredits = 100,
    aiStepMs = 600,
    aiImageGeneration = true,
}: TMockBackendOptions = {}): TMockBackend => {
    const ctx = createMockContext({ events, latencyMs });

    const load = (s: TMockSeed) => {
        chapterMock.load(s);
        mapMock.load(s);
        storyMock.load();
        for (const part of [structureMock, entitiesMock, engineMock]) part.load(s);
        sourceMock.load();
        imageMock.load();
        git.load();
        ai.load();
    };

    const git = createGitMock(ctx, {
        storyId: MOCK_STORY.id,
        storyAuthor: MOCK_STORY.author,
        available: gitAvailable,
    });

    const ai = createAiMock(ctx, {
        available: aiAvailable,
        imageGeneration: aiImageGeneration,
        enabled: () => storyMock.aiFeature(),
        credits: aiCredits,
        stepMs: aiStepMs,
        images: { store: (owner, id, version, data) => imageMock.store(owner, id, version, data) },
    });

    const holders = (): TMockHolder[] => [...entitiesMock.holders(), ...chapterMock.holders()];

    const structureMock = createStructureMock(ctx, {
        holders,
        builtInIds: (target) => (target.source === 'chapters' ? chapterMock.ids() : entitiesMock.ids(target.kind)),
    });

    const entitiesMock = createEntitiesMock(ctx, {
        structure: structureMock,
        onLocationDeleted: (locationId) => mapMock.removeLocation(locationId),
    });

    const chapterMock = createChapterMock(ctx, { entities: entitiesMock });

    const engineMock = createEngineMock(ctx);

    const mapMock = createMapMock(ctx);

    const imageMock = createImageMock(ctx, {
        entities: entitiesMock,
        chapters: chapterMock,
        ai,
    });

    const sourceMock = createSourceMock(ctx, { chapters: chapterMock });

    const storyMock = createStoryMock(ctx, {
        hasLandingImage: () => imageMock.exists('story', STORY_LANDING_IMAGE_ID),
        git,
        entities: entitiesMock,
        chapters: chapterMock,
    });

    const auth = createAuthMock(ctx, { gitAvailable, listItem: storyMock.listItem });

    load(seed ?? createMockSeed());

    const backend: TMockBackend = {
        simulateExternalChange: (kind, id) => {
            const version =
                kind === 'chapter' || kind === 'passage' || kind === 'trigger'
                    ? chapterMock.bump(kind, id)
                    : kind === 'entity'
                      ? entitiesMock.bump(id)
                      : kind === 'map'
                        ? mapMock.bump(id)
                        : ctx.nextVersion();
            ctx.broadcast({ kind, id, version, op: 'updated' });
        },
        apis: {
            auth: auth.routes,
            story: storyMock.routes,
            git: git.routes,
            structure: structureMock.routes,
            entities: entitiesMock.routes,
            ai: ai.routes,
            engine: engineMock.routes,
            source: sourceMock.routes,
            image: imageMock.routes,
            map: mapMock.routes,
            chapter: chapterMock.routes,
        },
        simulateRemoteGitCommit: git.simulateRemoteCommit,
        reset: () => load(seed ?? createMockSeed()),
    };
    return backend;
};
