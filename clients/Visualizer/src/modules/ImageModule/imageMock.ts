import {
    LANDING_IMAGE_FILE,
    STORY_LANDING_IMAGE_ID,
    type TImageDto,
    type TImageOwner,
    type TVersion,
} from '@story/protocol';
import type { TMockContext } from '../../core/mock/mockContext';
import { notFound } from '../../core/mock/mockHelpers';
import type { TAiMock } from '../AiModule/aiMock';
import type { TChapterMock } from '../ChapterModule/chapterMock';
import type { TEntitiesMock } from '../EntitiesModule/entitiesMock';
import type { TImageApi } from './imageApi';

// base64 of `RIFF`, how a webp starts
const WEBP_BASE64_PREFIX = 'UklGR';

type TImageMockOptions = {
    entities: Pick<TEntitiesMock, 'find'>;
    chapters: Pick<TChapterMock, 'passage'>;
    ai: Pick<TAiMock, 'generateImage'>;
};

export type TImageMock = {
    routes: TImageApi;
    load: () => void;
    exists: (owner: TImageOwner, id: string) => boolean;
    store: (owner: TImageOwner, id: string, version: TVersion, data: string) => TImageDto;
};

export const createImageMock = (ctx: TMockContext, { entities, chapters, ai }: TImageMockOptions): TImageMock => {
    let images = new Map<string, TImageDto>();

    const fileOf = (owner: TImageOwner, id: string): string => {
        if (owner === 'story') {
            return id === STORY_LANDING_IMAGE_ID ? LANDING_IMAGE_FILE : notFound(`story image "${id}"`);
        }
        const { file } =
            owner === 'passages'
                ? chapters.passage(id)
                : (entities.find(owner, id) ?? notFound(`${owner}/${id} "${id}"`));
        return file.replace(/\.ts$/, '.png');
    };

    const imageOf = (owner: TImageOwner, id: string): TImageDto =>
        images.get(`${owner}/${id}`) ?? { owner, id, file: fileOf(owner, id), version: '', url: null };

    // no change event, like the server: an image is not a resource of `dto/events.ts`
    const store = (owner: TImageOwner, id: string, version: TVersion, data: string): TImageDto => {
        const current = imageOf(owner, id);
        ctx.checkVersion(current, version);
        const type = data.startsWith(WEBP_BASE64_PREFIX) ? 'webp' : 'png';
        const next: TImageDto = {
            ...current,
            file: current.file.replace(/\.[^./]+$/, `.${type}`),
            version: ctx.nextVersion(),
            url: `data:image/${type};base64,${data}`,
        };
        images.set(`${owner}/${id}`, next);
        return next;
    };

    const routes: TImageApi = {
        getImage: ({ owner, id }) => ctx.reply(() => imageOf(owner, id)),
        uploadImage: ({ owner, id }, { version, data }) =>
            ctx.write('uploadImage', () => store(owner, id, version, data)),
        deleteImage: ({ owner, id }, { version }) =>
            ctx.write('deleteImage', () => {
                ctx.checkVersion(imageOf(owner, id), version);
                images.delete(`${owner}/${id}`);
                return imageOf(owner, id);
            }),
        generateImage: (params, body) => ai.generateImage(params, body),
        listImageFiles: () =>
            ctx.reply(() => [...images.values()].flatMap(({ file, url }) => (url === null ? [] : [{ file, url }]))),
    };

    const load = () => {
        images = new Map();
    };

    return { routes, load, exists: (owner, id) => images.has(`${owner}/${id}`), store };
};
