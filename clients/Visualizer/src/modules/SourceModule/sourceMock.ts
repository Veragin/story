import type { TChapterDto, TPassageDto, TSourceDto, TSourceOwner } from '@story/protocol';
import type { TMockContext } from '../../core/mock/mockContext';
import type { TSourceApi } from './sourceApi';

type TSourceMockOptions = {
    chapter: (chapterId: string) => TChapterDto;
    passage: (passageId: string) => TPassageDto;
};

export type TSourceMock = {
    routes: TSourceApi;
    load: () => void;
};

export const createSourceMock = (ctx: TMockContext, { chapter, passage }: TSourceMockOptions): TSourceMock => {
    let sources = new Map<string, TSourceDto>();

    const sourceOf = (owner: TSourceOwner, id: string): TSourceDto => {
        const saved = sources.get(`${owner}/${id}`);
        if (saved) return saved;
        const { version, ...dto } = owner === 'chapter' ? chapter(id) : passage(id);
        const name = `${owner === 'chapter' ? id : id.split('-').pop()}${owner === 'chapter' ? 'Chapter' : 'Passage'}`;
        const text = `// mock api: this is the ${owner} as JSON, not its real source\nexport const ${name} = ${JSON.stringify(dto, null, 4)};\n`;
        return { file: dto.file, text, version: `src-${version}` };
    };

    const routes: TSourceApi = {
        getSource: ({ owner, id }) => ctx.reply(() => sourceOf(owner, id)),
        updateSource: ({ owner, id }, { version, text }) =>
            ctx.write('updateSource', () => {
                const current = sourceOf(owner, id);
                ctx.checkVersion(current, version);
                const next: TSourceDto = { file: current.file, text, version: ctx.nextVersion() };
                sources.set(`${owner}/${id}`, next);
                const chapterId = owner === 'chapter' ? id : passage(id).chapterId;
                ctx.emit({ kind: owner, id, version: next.version, op: 'updated', chapterId });
                return next;
            }),
    };

    const load = () => {
        sources = new Map();
    };

    return { routes, load };
};
