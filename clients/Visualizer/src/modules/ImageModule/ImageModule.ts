import type { TImageDto, TImageOwner, TVersion } from '@story/protocol';
import type { AiModule } from '../AiModule/AiModule';
import type { TImageApi, TStoryImageFile } from './imageApi';

type TImageModuleOptions = {
    api: TImageApi;
    ai: Pick<AiModule, 'setCredits'>;
};

export class ImageModule {
    private readonly api: TImageApi;
    private readonly ai: Pick<AiModule, 'setCredits'>;

    constructor({ api, ai }: TImageModuleOptions) {
        this.api = api;
        this.ai = ai;
    }

    get = (owner: TImageOwner, id: string): Promise<TImageDto> => this.api.getImage({ owner, id });

    upload = (owner: TImageOwner, id: string, version: TVersion, data: string): Promise<TImageDto> =>
        this.api.uploadImage({ owner, id }, { version, data });

    remove = (owner: TImageOwner, id: string, version: TVersion): Promise<TImageDto> =>
        this.api.deleteImage({ owner, id }, { version });

    // paid in AI credits
    generate = async (owner: TImageOwner, id: string, version: TVersion, prompt: string): Promise<TImageDto> => {
        const { credits, ...image } = await this.api.generateImage({ owner, id }, { prompt, version });
        this.ai.setCredits(credits);
        return image;
    };

    listFiles = (): Promise<TStoryImageFile[]> => this.api.listImageFiles();
}
