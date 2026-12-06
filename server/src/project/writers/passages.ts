import path from 'node:path';
import type {
    TCreatePassageBody,
    TDeletePassageBody,
    TOkDto,
    TPassageDto,
    TPassageType,
    TUpdatePassageBody,
} from '@story/protocol';
import type { SourceFile } from 'ts-morph';
import { version as hash } from '../../events/version';
import { HttpError } from '../../common/HttpError';
import { removePassagePositions } from '../../json/storeCleanup';
import { deleteFiles, siblingImages } from '../images';
import { capitalize, deepEqual, formatPassageDoc, isPassageType, PASSAGE_TYPES } from '@story/shared';
import { getProp, quote, setJsDoc, translated } from '../ast';
import { PASSAGE_FIELDS, PASSAGE_OPTIONAL, passageDocNode, readPassage, readPassageFile } from '../readers/passages';
import { diagnosticsAsReferences, findStringReferences, passagesAddPassage, passagesRemovePassage } from '../registry';
import {
    assertId,
    chapterCharacterFiles,
    chapterFile,
    characterPassageUnionName,
    findPassageFile,
    passageSource,
    type TPassageSource,
} from '../story';
import type { SourceProject } from '../SourceProject';
import { applyPartial } from '../values';
import { asBody, assertCurrentVersion, DERIVED_FIELDS, optionalText, type TWriter } from './common';
import { parseFlag } from './structureBody';

const PASSAGE_DERIVED = [
    ...DERIVED_FIELDS,
    'passageId',
    'chapterId',
    'characterId',
    'localId',
    'params',
    'preamble',
    'type',
    'docComment',
    'split',
];

const newPassageFields: Record<TPassageType, (title: string, selfId: string) => string> = {
    start: (title) => `    type: 'start',\n    description: ${title},\n`,
    screen: (title) => `    type: 'screen',\n    title: ${title},\n    image: '',\n\n    body: [],\n`,
    linear: (title) => `    type: 'linear',\n    title: ${title},\n    image: '',\n    body: '',\n`,
    redirect: () => `    type: 'redirect',\n    body: [],\n`,
    // points at itself so it type-checks until the author retargets it
    finish: (_title, selfId) => `    type: 'finish',\n    nextPassageId: ${selfId},\n`,
};

export const newPassageText = (
    chapterId: string,
    characterId: string,
    localId: string,
    type: TPassageType,
    title: string
) => {
    const union = characterPassageUnionName(chapterId, characterId);
    const fields = newPassageFields[type](translated(title), quote(`${chapterId}-${characterId}-${localId}`));
    return `import { TPassage } from '@story/types';
import { ${union} } from '../${chapterId}.passages';

export const ${localId}Passage = (): TPassage<'${chapterId}', '${characterId}', ${union}> => ({
    chapterId: '${chapterId}',
    characterId: '${characterId}',
    id: '${localId}',

${fields}});
`;
};

export const createPassage = ({ sp, bus }: TWriter, chapterId: string, rawBody: TCreatePassageBody) =>
    sp.run(async (): Promise<TPassageDto> => {
        const body = asBody(rawBody);
        chapterFile(sp, chapterId);
        const characterId = assertId(body.characterId, 'characterId');
        const localId = assertId(body.localId, 'localId');
        const type = body.type;
        if (!isPassageType(type)) throw HttpError.badRequest(`Field "type" must be one of ${PASSAGE_TYPES.join(', ')}`);
        const title = optionalText(body, 'title') ?? capitalize(localId);
        if (!chapterCharacterFiles(sp, chapterId).has(characterId)) {
            throw HttpError.badRequest(
                `Character "${characterId}" is not in chapter "${chapterId}" — add the character to the chapter first`
            );
        }
        const passageId = `${chapterId}-${characterId}-${localId}`;
        try {
            findPassageFile(sp, passageId);
            throw HttpError.exists(`Passage "${passageId}" already exists`);
        } catch (e) {
            if (!(e instanceof HttpError) || e.status !== 404) throw e;
        }
        const file = path.join(sp.root.paths.characterPassagesDir(chapterId, characterId), `${localId}.ts`);
        const s = sp.session();
        s.apply(() => {
            s.create(file, newPassageText(chapterId, characterId, localId, type, title));
            passagesAddPassage(s, chapterId, characterId, passageId, file, `${localId}Passage`);
        });
        await s.commit(bus, (texts) => ({
            kind: 'passage',
            id: passageId,
            chapterId,
            version: versionOf(texts.get(file)),
            op: 'created',
        }));
        return readPassage(sp, passageId);
    });

const editedPassageSource = (sp: SourceProject, file: SourceFile): TPassageSource => {
    const src = passageSource(file);
    if (!src) throw new Error(`${sp.root.rel(file.getFilePath())}: no passage function returning an object`);
    return src;
};

// a field of both types keeps its value unless it is read differently (`body`)
const keptFields = (from: TPassageType, to: TPassageType): string[] =>
    Object.entries(PASSAGE_FIELDS[from])
        .filter(([key, field]) => {
            const next = PASSAGE_FIELDS[to][key];
            return next !== undefined && deepEqual(next.schema, field.schema);
        })
        .map(([key]) => key);

const assertRequiredFields = (body: Record<string, unknown>, from: TPassageType, to: TPassageType) => {
    const kept = keptFields(from, to);
    const missing = Object.keys(PASSAGE_FIELDS[to]).filter(
        (key) => !PASSAGE_OPTIONAL[to].includes(key) && !kept.includes(key) && (body[key] ?? null) === null
    );
    if (missing.length > 0) {
        throw HttpError.badRequest(`A ${to} passage needs ${missing.map((key) => `"${key}"`).join(', ')}`);
    }
};

const rewriteType = (src: TPassageSource, from: TPassageType, to: TPassageType) => {
    const kept = keptFields(from, to);
    for (const key of Object.keys(PASSAGE_FIELDS[from])) {
        if (!kept.includes(key)) getProp(src.obj, key)?.remove();
    }
    const typeProp = getProp(src.obj, 'type');
    if (typeProp) typeProp.setInitializer(quote(to));
    else src.obj.addPropertyAssignment({ name: 'type', initializer: quote(to) });
};

// not ready is the default, so the source drops the property instead of spelling out `false`
const withoutDefaultReady = (body: Record<string, unknown>) =>
    body.isReady === false ? { ...body, isReady: null } : body;

const versionOf = (text: string | null | undefined) => (text ? hash(text) : null);

export const updatePassage = ({ sp, bus }: TWriter, passageId: string, rawBody: TUpdatePassageBody) =>
    sp.run(async (): Promise<TPassageDto> => {
        const body = asBody(rawBody);
        const sf = findPassageFile(sp, passageId);
        const current = readPassageFile(sp, sf);
        assertCurrentVersion(body, current);
        const type = body.type ?? current.type;
        if (!isPassageType(type)) throw HttpError.badRequest(`Field "type" must be one of ${PASSAGE_TYPES.join(', ')}`);
        if (type !== current.type) assertRequiredFields(body, current.type, type);
        const docComment = optionalText(body, 'docComment');
        const split = body.split === undefined ? undefined : parseFlag(body.split, 'split');
        const abs = sf.getFilePath();
        const s = sp.session();
        s.apply(() => {
            const file = s.edit(abs);
            const src = editedPassageSource(sp, file);
            if (type !== current.type) rewriteType(src, current.type, type);
            applyPartial(src.obj, withoutDefaultReady(body), PASSAGE_FIELDS[type], file, {
                skip: PASSAGE_DERIVED,
                optional: PASSAGE_OPTIONAL[type],
            });
            // re-read: applyPartial's edits forget the navigated nodes
            if (docComment !== undefined || split !== undefined) {
                setJsDoc(
                    passageDocNode(editedPassageSource(sp, file)),
                    formatPassageDoc({
                        split: split ?? current.split,
                        description: docComment ?? current.docComment,
                    })
                );
            }
        });
        await s.commit(
            bus,
            (texts) => ({
                kind: 'passage',
                id: passageId,
                chapterId: current.chapterId,
                version: hash(texts.get(abs) ?? sf.getFullText()),
                op: 'updated',
            }),
            { fields: { file: abs } }
        );
        return readPassage(sp, passageId);
    });

export const deletePassage = ({ sp, bus }: TWriter, passageId: string, rawBody: TDeletePassageBody) =>
    sp.run(async (): Promise<TOkDto> => {
        const body = asBody(rawBody);
        const sf = findPassageFile(sp, passageId);
        const current = readPassageFile(sp, sf);
        assertCurrentVersion(body, current);
        const abs = sf.getFilePath();
        const passagesFile = sp.root.paths.chapterPassagesFile(current.chapterId);
        const refs = findStringReferences(sp, new Set([passageId]), (f) => f === abs || f === passagesFile);
        if (refs.length > 0) throw HttpError.referenced(refs, `Passage "${passageId}" is still referenced`);
        const s = sp.session();
        s.apply(() => {
            s.delete(abs);
            passagesRemovePassage(s, current.chapterId, current.characterId, passageId, abs);
        });
        s.after((tx) => removePassagePositions(tx, current.chapterId, [passageId]));
        s.after((tx) => deleteFiles(tx, siblingImages(abs)));
        await s.commit(
            bus,
            () => ({ kind: 'passage', id: passageId, chapterId: current.chapterId, version: null, op: 'deleted' }),
            { asReferences: (d) => diagnosticsAsReferences(sp, d) }
        );
        return { ok: true };
    });
