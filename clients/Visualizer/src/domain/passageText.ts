import { isCode, type TFunctionDto, type TPassageDto, type TPassageEdgeDto } from '@story/protocol';

const PASSAGE_ID_RE = /['"`]([A-Za-z0-9_]+-[A-Za-z0-9_]+-[A-Za-z0-9_]*)['"`]/g;

export const passageIdPrefix = (chapterId: string, characterId: string) => `${chapterId}-${characterId}-`;

export const displayText = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value !== '' ? value : fallback;

export const passageTitle = (p: TPassageDto): string =>
    p.type === 'screen' || p.type === 'linear' ? displayText(p.title, p.localId) : p.localId;

const isConditional = (item: { condition?: TFunctionDto }) =>
    item.condition !== undefined && item.condition.code.trim() !== 'true';

export const extractEdges = (
    passages: TPassageDto[],
    known: ReadonlySet<string> = new Set(passages.map((p) => p.passageId))
): TPassageEdgeDto[] => {
    const edges: TPassageEdgeDto[] = [];
    const add = (from: string, value: unknown, kind: TPassageEdgeDto['kind'], underCode = false) => {
        if (typeof value === 'string') {
            edges.push({ from, to: value, kind, conditional: underCode, resolved: known.has(value) });
        } else if (isCode(value)) {
            for (const [, to] of value.code.matchAll(PASSAGE_ID_RE)) {
                edges.push({ from, to, kind, conditional: true, resolved: known.has(to) });
            }
        }
    };
    for (const p of passages) {
        if (p.type === 'screen') {
            if (isCode(p.body)) {
                add(p.passageId, p.body, 'link');
                continue;
            }
            for (const item of p.body) {
                const conditional = isConditional(item);
                if (item.links === undefined) continue;
                if (isCode(item.links)) {
                    add(p.passageId, item.links, 'link');
                    continue;
                }
                for (const link of item.links) add(p.passageId, link.passageId, 'link', conditional);
            }
        } else if (p.type === 'redirect') {
            if (isCode(p.body)) {
                add(p.passageId, p.body, 'redirect');
                continue;
            }
            for (const item of p.body) {
                add(p.passageId, item.redirect, 'redirect', isConditional(item));
            }
        } else if (p.nextPassageId !== undefined) {
            add(p.passageId, p.nextPassageId, 'next');
        }
    }
    return edges;
};
