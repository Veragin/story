import { buildPath } from '@story/protocol';
import { isStoryImageFile } from '@story/shared';
import { routeCall, routeCallWithBody } from '../../core/http/routeCall';
import type { TRequest } from '../../core/http/request';
import { STORY_ID } from '../../core/story';

export type TStoryImageFile = {
    file: string;
    url: string;
};

export type TImageApiOptions = {
    storyId?: string;
    baseUrl?: string;
};

export const createImageApi = (request: TRequest, { storyId = STORY_ID, baseUrl = '' }: TImageApiOptions = {}) => ({
    getImage: routeCall(request, 'getImage'),
    uploadImage: routeCallWithBody(request, 'uploadImage'),
    deleteImage: routeCallWithBody(request, 'deleteImage'),
    generateImage: routeCallWithBody(request, 'generateImage'),
    listImageFiles: async (): Promise<TStoryImageFile[]> =>
        (await request('getPlayManifest', {})).files
            .filter(isStoryImageFile)
            .map((file) => ({ file, url: baseUrl + buildPath(storyId, 'getPlayFile', { file }) })),
});

export type TImageApi = ReturnType<typeof createImageApi>;
