import type { TEngineSection, TEngineSectionDto, TVersion } from '@story/protocol';
import type { TEngineApi } from './engineApi';

type TEngineContent = { description?: string; code?: string };

type TEngineModuleOptions = {
    api: TEngineApi;
};

export class EngineModule {
    private readonly api: TEngineApi;

    constructor({ api }: TEngineModuleOptions) {
        this.api = api;
    }

    get = (section: TEngineSection): Promise<TEngineSectionDto> => this.api.getEngineSection({ section });

    save = (section: TEngineSection, version: TVersion, content: TEngineContent): Promise<TEngineSectionDto> =>
        this.api.updateEngineSection({ section }, { version, ...content });

    // answers the section as it is without its file: the default
    remove = (section: TEngineSection, version: TVersion): Promise<TEngineSectionDto> =>
        this.api.updateEngineSection({ section }, { version, delete: true });
}
