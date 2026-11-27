import type { TMockApi } from '../api/mockApi';
import { StoryEvents } from '../core/events/StoryEvents';
import { createRequest, type TRequest, type TRequestOptions } from '../core/http/request';
import { goToLanding } from '../core/story';
import { createAuthApi } from '../modules/AuthModule/authApi';
import { AuthModule } from '../modules/AuthModule/AuthModule';
import { createStoryApi, type TStoryApi } from '../modules/StoryModule/storyApi';
import { StoryModule } from '../modules/StoryModule/StoryModule';
import { createGitApi, type TGitApi } from '../modules/GitModule/gitApi';
import { GitModule } from '../modules/GitModule/GitModule';
import { createStructureApi, type TStructureApi } from '../modules/StructureModule/structureApi';
import { StructureModule } from '../modules/StructureModule/StructureModule';
import { createEntitiesApi, type TEntitiesApi } from '../modules/EntitiesModule/entitiesApi';
import { EntitiesModule } from '../modules/EntitiesModule/EntitiesModule';
import { createAiApi, type TAiApi, type TAiStreamOptions } from '../modules/AiModule/aiApi';
import { AiModule } from '../modules/AiModule/AiModule';
import { PassageIndex } from '../modules/AiModule/PassageIndex';
import { createEngineApi, type TEngineApi } from '../modules/EngineModule/engineApi';
import { EngineModule } from '../modules/EngineModule/EngineModule';
import { createSourceApi, type TSourceApi } from '../modules/SourceModule/sourceApi';
import { SourceModule } from '../modules/SourceModule/SourceModule';
import { createImageApi, type TImageApi } from '../modules/ImageModule/imageApi';
import { ImageModule } from '../modules/ImageModule/ImageModule';
import { createMapApi, type TMapApi } from '../modules/MapModule/mapApi';
import { MapModule } from '../modules/MapModule/MapModule';
import { createChapterApi, type TChapterApi } from '../modules/ChapterModule/chapterApi';
import { ChapterModule } from '../modules/ChapterModule/ChapterModule';

// no `auth`: AuthModule is built first, on its own slice, because the request needs its login prompt
export type TModuleApis = {
    story: TStoryApi;
    git: TGitApi;
    structure: TStructureApi;
    entities: TEntitiesApi;
    ai: TAiApi;
    engine: TEngineApi;
    source: TSourceApi;
    image: TImageApi;
    map: TMapApi;
    chapter: TChapterApi;
};

export type TModules = {
    auth: AuthModule;
    story: StoryModule;
    git: GitModule;
    structure: StructureModule;
    entities: EntitiesModule;
    ai: AiModule;
    engine: EngineModule;
    source: SourceModule;
    image: ImageModule;
    map: MapModule;
    chapter: ChapterModule;
    events: StoryEvents;
};

export type TModuleDeps = {
    auth: AuthModule;
    events: StoryEvents;
};

export const createModuleApis = (request: TRequest, aiStream: TAiStreamOptions = {}): TModuleApis => ({
    story: createStoryApi(request),
    git: createGitApi(request),
    structure: createStructureApi(request),
    entities: createEntitiesApi(request),
    ai: createAiApi(request, aiStream),
    engine: createEngineApi(request),
    source: createSourceApi(request),
    image: createImageApi(request),
    map: createMapApi(request),
    chapter: createChapterApi(request),
});

export const buildModules = (apis: TModuleApis, { auth, events }: TModuleDeps): TModules => {
    const story = new StoryModule({ api: apis.story, auth });
    const chapter = new ChapterModule({ api: apis.chapter, events });
    const entities = new EntitiesModule({ api: apis.entities, story, chapters: chapter, events });
    const ai = new AiModule({
        api: apis.ai,
        auth,
        entities,
        passages: new PassageIndex({ story, chapters: chapter, events, entities }),
    });
    return {
        auth,
        story,
        git: new GitModule({ api: apis.git, auth, events }),
        structure: new StructureModule({ api: apis.structure, events, entities }),
        entities,
        ai,
        engine: new EngineModule({ api: apis.engine }),
        source: new SourceModule({ api: apis.source, events }),
        image: new ImageModule({ api: apis.image, ai }),
        map: new MapModule({ api: apis.map }),
        chapter,
        events,
    };
};

type TBackend = { events: StoryEvents; modules: TModules };

let backend: TBackend | null = null;

const httpBackend = (): TBackend => {
    // the auth routes must not open the login prompt themselves
    const auth = new AuthModule({ api: createAuthApi(createRequest()), onCancel: goToLanding });
    const events = new StoryEvents({ auth: auth.streamAuth(() => request('getStoryInfo', {})) });
    const options: TRequestOptions = {
        onSaved: (version) => events.markSaved(version),
        onMutation: () => events.hold(),
        onStoryWrite: () => events.notifyWrite(),
        onUnauthorized: (error) => auth.requireLogin(error),
    };
    const request = createRequest(options);
    const apis = createModuleApis(request, { streamAuth: auth.streamAuth });
    return { events, modules: buildModules(apis, { auth, events }) };
};

const mockBackend = (mock: TMockApi, events: StoryEvents): TBackend => ({
    events,
    modules: buildModules(mock.apis, { auth: new AuthModule({ api: mock.apis.auth }), events }),
});

export const legacyBackend = (): TBackend => (backend ??= httpBackend());

export const createModules = async (): Promise<TModules> => {
    if (import.meta.env.VITE_VISUALIZER_API === 'mock') {
        const { createMockApi } = await import('../api/mockApi');
        const events = new StoryEvents({ createEventSource: null });
        backend = mockBackend(createMockApi({ events }), events);
    }
    return legacyBackend().modules;
};
