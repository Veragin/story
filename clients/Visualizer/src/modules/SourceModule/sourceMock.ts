import type { TSourceDto, TSourceOwner } from '@story/protocol';
import type { TMockContext } from '../../core/mock/mockContext';
import type { TChapterMock } from '../ChapterModule/chapterMock';
import type { TSourceApi } from './sourceApi';

type TSourceMockOptions = {
    chapters: Pick<TChapterMock, 'chapter' | 'passage'>;
};

export type TSourceMock = {
    routes: TSourceApi;
    load: () => void;
};

export const createSourceMock = (ctx: TMockContext, { chapters }: TSourceMockOptions): TSourceMock => {
    let sources = new Map<string, TSourceDto>();

    const sourceOf = (owner: TSourceOwner, id: string): TSourceDto => {
        const saved = sources.get(`${owner}/${id}`);
        if (saved) return saved;
        const { version, ...dto } = owner === 'chapter' ? chapters.chapter(id) : chapters.passage(id);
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
                const chapterId = owner === 'chapter' ? id : chapters.passage(id).chapterId;
                ctx.emit({ kind: owner, id, version: next.version, op: 'updated', chapterId });
                return next;
            }),
    };

    const load = () => {
        sources = new Map();
    };

    return { routes, load };
};
