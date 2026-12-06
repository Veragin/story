import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDefaultMap } from '../src/json/mapFile';
import { changedFiles, snapshot, startSourceApp, storyProblems, tscTemp } from './helpers/sourceHelpers';

let t: Awaited<ReturnType<typeof startSourceApp>>;

beforeEach(async () => {
    t = await startSourceApp();
});
afterEach(async () => {
    await t.close();
});

const read = (rel: string) => readFile(path.join(t.project.root, rel), 'utf8');
const exists = (rel: string) => existsSync(path.join(t.project.root, rel));

const expectHealthy = async () => {
    expect(await storyProblems(t.project.root)).toEqual([]);
};

const expectTsc = async () => {
    const tsc = await tscTemp(t.project.root);
    expect(tsc.output).toBe('');
    expect(tsc.ok).toBe(true);
};

describe('passages', () => {
    it('keeps a closure in a code field when a sibling literal changes', async () => {
        const forest = (await t.get('/api/stories/example/passages/village-thomas-forest')).body;
        const link = forest.body[0].links[0];
        const closure = "() => {\n    // keep me\n    console.log('hunted');\n}";
        let res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: forest.version,
            body: [{ ...forest.body[0], links: [{ ...link, onFinish: { code: closure } }] }],
        });
        expect(res.status).toBe(200);
        let text = await read('data/chapters/village/thomas.passages/forest.ts');
        expect(text).toContain('// keep me');
        expect(text).toContain("console.log('hunted');");

        const after = res.body;
        const nextLink = { ...after.body[0].links[0], text: 'Lets hunt deer' };
        res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: after.version,
            body: [{ ...after.body[0], links: [nextLink] }],
        });
        expect(res.status).toBe(200);
        text = await read('data/chapters/village/thomas.passages/forest.ts');
        expect(text).toContain("text: _('Lets hunt deer')");
        expect(text).toContain('// keep me');
        expect(text).toContain("console.log('hunted');");
        expect(text).toContain('cost: s.time.s < 10 ? DeltaTime.fromMin(1) : DeltaTime.fromMin(2),');
        expect(res.body.body[0].links[0].onFinish.code).toContain("console.log('hunted');");
        await expectHealthy();
        await expectTsc();
    }, 60_000);

    it('edits the description of execute (a JSDoc) without touching its code, and removes execute', async () => {
        const file = 'data/chapters/village/thomas.passages/forest.ts';
        const url = '/api/stories/example/passages/village-thomas-forest';
        const original = await read(file);
        const forest = (await t.get(url)).body;
        const code = forest.execute.code;
        const put = async (patch: Record<string, unknown>) => {
            const current = (await t.get(url)).body;
            const res = await t.put(url, { version: current.version, ...patch });
            expect(res.status, JSON.stringify(res.body)).toBe(200);
            return res.body;
        };

        let dto = await put({ execute: { code, description: 'Heals Annie.' } });
        expect(dto.execute).toEqual({ code, description: 'Heals Annie.' });
        expect(await read(file)).toBe(
            original.replace('/** Annie gets healed when she is weak. */', '/** Heals Annie. */')
        );

        dto = await put({ execute: { code, description: 'Heals */ Annie.' } });
        expect(dto.execute.description).toBe('Heals */ Annie.');
        expect(await read(file)).toContain('/** Heals *\\/ Annie. */');

        dto = await put({ execute: { code, description: 'Heals Annie\nwhen she is weak.' } });
        expect(dto.execute).toEqual({ code, description: 'Heals Annie\nwhen she is weak.' });
        expect(await read(file)).toContain(
            '    /**\n     * Heals Annie\n     * when she is weak.\n     */\n    execute: () => {'
        );

        dto = await put({ execute: { code } });
        expect(dto.execute).toEqual({ code });
        expect(await read(file)).toBe(original.replace('    /** Annie gets healed when she is weak. */\n', ''));

        dto = await put({ execute: { code, description: 'Annie gets healed when she is weak.' } });
        expect(await read(file)).toBe(original);

        dto = await put({ execute: null });
        expect(dto.execute).toBeUndefined();
        let text = await read(file);
        expect(text).not.toContain('execute');
        expect(text).not.toContain('Annie gets healed');
        expect(text).toContain("    id: 'forest',\n\n    type: 'screen',");

        dto = await put({ execute: { code: '', description: 'Something happens.' } });
        expect(dto.execute).toEqual({ code: '() => {}', description: 'Something happens.' });
        text = await read(file);
        expect(text).toMatch(/ {4}id: 'forest',\n\s*\/\*\* Something happens\. \*\/\n {4}execute: \(\) => \{\},\n/);
        await expectHealthy();
        await expectTsc();
    }, 60_000);

    it('reads, adds, changes and removes the doc comment above the passage function', async () => {
        const file = 'data/chapters/village/thomas.passages/intro.ts';
        const url = '/api/stories/example/passages/village-thomas-intro';
        const original = await read(file);
        const declaration = 'export const introPassage = ';
        const before = (await t.get(url)).body;
        expect(before.docComment).toBe('');
        const put = async (patch: Record<string, unknown>) => {
            const current = (await t.get(url)).body;
            const res = await t.put(url, { version: current.version, ...patch });
            expect(res.status, JSON.stringify(res.body)).toBe(200);
            return res.body;
        };

        let dto = await put({ docComment: 'Thomas wakes up in the forest.' });
        expect(dto.docComment).toBe('Thomas wakes up in the forest.');
        expect(dto.version).not.toBe(before.version);
        expect(await read(file)).toBe(
            original.replace(declaration, `/** Thomas wakes up in the forest. */\n${declaration}`)
        );

        dto = await put({ docComment: 'Thomas wakes up.\n\nHe hears a wolf.' });
        expect(dto.docComment).toBe('Thomas wakes up.\n\nHe hears a wolf.');
        expect(await read(file)).toBe(
            original.replace(declaration, `/**\n * Thomas wakes up.\n *\n * He hears a wolf.\n */\n${declaration}`)
        );

        dto = await put({ title: 'Morning' });
        expect(dto.docComment).toBe('Thomas wakes up.\n\nHe hears a wolf.');

        dto = await put({ docComment: '' });
        expect(dto.docComment).toBe('');
        expect(await read(file)).toBe(original.replace("title: _('Intro')", "title: _('Morning')"));
        await expectHealthy();
    }, 60_000);

    it('stores the split flag as the first line of the doc comment', async () => {
        const file = 'data/chapters/village/thomas.passages/intro.ts';
        const url = '/api/stories/example/passages/village-thomas-intro';
        const original = await read(file);
        const declaration = 'export const introPassage = ';
        const withDoc = (doc: string) => original.replace(declaration, `${doc}\n${declaration}`);
        const put = async (patch: Record<string, unknown>) => {
            const current = (await t.get(url)).body;
            const res = await t.put(url, { version: current.version, ...patch });
            expect(res.status, JSON.stringify(res.body)).toBe(200);
            return res.body;
        };
        expect((await t.get(url)).body.split).toBe(false);

        let dto = await put({ split: true });
        expect(dto).toMatchObject({ split: true, docComment: '' });
        expect(await read(file)).toBe(withDoc('/** @split */'));

        dto = await put({ docComment: 'Thomas wanders the forest.' });
        expect(dto).toMatchObject({ split: true, docComment: 'Thomas wanders the forest.' });
        expect(await read(file)).toBe(withDoc('/**\n * @split\n * Thomas wanders the forest.\n */'));

        dto = await put({ title: 'Morning' });
        expect(dto).toMatchObject({ split: true, docComment: 'Thomas wanders the forest.' });

        dto = await put({ split: false });
        expect(dto).toMatchObject({ split: false, docComment: 'Thomas wanders the forest.' });
        expect(await read(file)).toBe(
            withDoc('/** Thomas wanders the forest. */').replace("title: _('Intro')", "title: _('Morning')")
        );

        dto = await put({ split: true, docComment: 'Berries.\n\nThe herbalist.' });
        expect(dto).toMatchObject({ split: true, docComment: 'Berries.\n\nThe herbalist.' });

        await writeFile(path.join(t.project.root, file), withDoc('/**\n * @split\n *\n * Lost in the woods.\n */'));
        expect((await t.get(url)).body).toMatchObject({ split: true, docComment: 'Lost in the woods.' });

        dto = await put({ split: false, docComment: '' });
        expect(dto).toMatchObject({ split: false, docComment: '' });
        expect(await read(file)).toBe(original);

        const res = await t.put(url, { version: dto.version, split: 'yes' });
        expect(res.status).toBe(400);
        await expectHealthy();
    }, 60_000);

    it('marks a passage ready and drops the property when it is unmarked', async () => {
        const file = 'data/chapters/village/thomas.passages/intro.ts';
        const url = '/api/stories/example/passages/village-thomas-intro';
        const original = await read(file);
        const put = async (patch: Record<string, unknown>) => {
            const current = (await t.get(url)).body;
            const res = await t.put(url, { version: current.version, ...patch });
            expect(res.status, JSON.stringify(res.body)).toBe(200);
            return res.body;
        };
        expect((await t.get(url)).body.isReady).toBe(false);

        let dto = await put({ isReady: true });
        expect(dto.isReady).toBe(true);
        expect(await read(file)).toContain("    type: 'screen',\n    isReady: true,\n    title: _('Intro'),");
        await expectTsc();

        dto = await put({ isReady: false });
        expect(dto.isReady).toBe(false);
        expect(await read(file)).toBe(original);
        await expectHealthy();
    }, 60_000);

    it('reads and writes descriptions of link onFinish and body conditions', async () => {
        const file = 'data/chapters/village/thomas.passages/forest.ts';
        const url = '/api/stories/example/passages/village-thomas-forest';
        const forest = (await t.get(url)).body;
        expect(forest.body[0].condition).toEqual({ code: 'true' });
        const item = forest.body[0];
        const link = item.links[0];
        let res = await t.put(url, {
            version: forest.version,
            body: [
                {
                    ...item,
                    condition: { code: 's.time.s >= 0', description: 'Always, really.' },
                    links: [{ ...link, onFinish: { code: '', description: 'Nothing yet.' } }],
                },
                { condition: { code: '', description: 'A stub condition.' }, text: 'More' },
            ],
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.body[0].condition).toEqual({ code: 's.time.s >= 0', description: 'Always, really.' });
        expect(res.body.body[0].links[0].onFinish).toEqual({ code: '() => {}', description: 'Nothing yet.' });
        expect(res.body.body[1].condition).toEqual({ code: 'true', description: 'A stub condition.' });
        let text = await read(file);
        expect(text).toContain('/** Always, really. */\n            condition: s.time.s >= 0,');
        expect(text).toContain('/** Nothing yet. */\n                    onFinish: () => {},');
        expect(text).toContain('/** A stub condition. */\n            condition: true,');

        res = await t.put(url, { version: res.body.version, body: [{ text: item.text, links: [link] }] });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        text = await read(file);
        expect(text).not.toContain('Always, really.');
        expect(text).not.toContain('Nothing yet.');
        expect(text).not.toContain('onFinish');
        expect(text).not.toContain('condition:');
        await expectHealthy();
        await expectTsc();
    }, 60_000);

    it('keeps a trigger closure when a sibling literal changes', async () => {
        const trigger = (await t.get('/api/stories/example/triggers/nobleHouseRobbery')).body;
        const before = await read('data/chapters/village/triggers.ts');
        const res = await t.put('/api/stories/example/triggers/nobleHouseRobbery', {
            version: trigger.version,
            description: 'Robbery!',
        });
        expect(res.status).toBe(200);
        const text = await read('data/chapters/village/triggers.ts');
        expect(text).toBe(before.replace("description: 'Noble house robbery'", "description: 'Robbery!'"));
    });

    it('answers 422 for invalid code and leaves the file unchanged', async () => {
        const before = await snapshot(t.project.root);
        const forest = (await t.get('/api/stories/example/passages/village-thomas-forest')).body;
        let res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: forest.version,
            title: { code: '1 +' },
        });
        expect(res.status).toBe(422);
        expect(res.body.error).toBe('invalid');
        expect(res.body.diagnostics[0].field).toBe('title');
        // smuggles a sibling property in
        res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: forest.version,
            title: { code: "'a', image: 'b'" },
        });
        expect(res.status).toBe(422);
        res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: forest.version,
            title: { code: '42' },
        });
        expect(res.status).toBe(422);
        expect(res.body.diagnostics[0]).toMatchObject({
            file: 'data/chapters/village/thomas.passages/forest.ts',
            code: 2322,
        });
        expect(res.body.diagnostics[0].line).toBeGreaterThan(1);
        // not in the passage id union
        const link = forest.body[0].links[0];
        res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: forest.version,
            body: [{ ...forest.body[0], links: [{ ...link, passageId: 'village-thomas-nowhere' }] }],
        });
        expect(res.status).toBe(422);
        expect(changedFiles(before, await snapshot(t.project.root))).toEqual([]);
        res = await t.put('/api/stories/example/passages/village-thomas-forest', {
            version: forest.version,
            title: 'Deep forest',
        });
        expect(res.status).toBe(200);
        expect(changedFiles(before, await snapshot(t.project.root))).toEqual([
            'data/chapters/village/thomas.passages/forest.ts',
        ]);
    });

    it('checks versions: stale → 409 and nothing changes, current → new version', async () => {
        const intro = (await t.get('/api/stories/example/passages/village-thomas-intro')).body;
        const before = await snapshot(t.project.root);
        let res = await t.put('/api/stories/example/passages/village-thomas-intro', {
            version: 'deadbeefdeadbeef',
            title: 'X',
        });
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('stale');
        expect(res.body.current.version).toBe(intro.version);
        res = await t.del('/api/stories/example/passages/village-thomas-intro', { version: 'deadbeefdeadbeef' });
        expect(res.status).toBe(409);
        expect(changedFiles(before, await snapshot(t.project.root))).toEqual([]);

        res = await t.put('/api/stories/example/passages/village-thomas-intro', {
            version: intro.version,
            title: 'The start',
        });
        expect(res.status).toBe(200);
        expect(res.body.title).toBe('The start');
        expect(await read('data/chapters/village/thomas.passages/intro.ts')).toContain("title: _('The start'),");
        expect(res.body.version).not.toBe(intro.version);
        expect((await t.get('/api/stories/example/passages/village-thomas-intro')).body.version).toBe(res.body.version);
        res = await t.put('/api/stories/example/passages/village-thomas-intro', {
            version: intro.version,
            title: 'Again',
        });
        expect(res.status).toBe(409);
        const file = path.join(t.project.root, 'data/chapters/village/thomas.passages/intro.ts');
        const current = (await t.get('/api/stories/example/passages/village-thomas-intro')).body;
        await writeFile(file, (await readFile(file, 'utf8')).replace(/image: '[^']*'/, "image: 'story'"));
        res = await t.put('/api/stories/example/passages/village-thomas-intro', {
            version: current.version,
            title: 'Again',
        });
        expect(res.status).toBe(409);
        expect(res.body.current.image).toBe('story');
    });

    it('creates, updates and deletes passages of every type', async () => {
        for (const type of ['start', 'screen', 'linear', 'redirect', 'finish'] as const) {
            const localId = `new${type}`;
            const id = `village-thomas-${localId}`;
            let res = await t.post('/api/stories/example/chapters/village/passages', {
                characterId: 'thomas',
                localId,
                type,
            });
            expect(res.status, JSON.stringify(res.body)).toBe(201);
            expect(res.body).toMatchObject({ passageId: id, type, exportName: `${localId}Passage` });
            expect(exists(`data/chapters/village/thomas.passages/${localId}.ts`)).toBe(true);
            expect(await read('data/chapters/village/village.passages.ts')).toContain(`'${id}': ${localId}Passage`);
            await expectHealthy();

            const screenItem = {
                condition: { code: 's.time.s > 0' },
                text: 'Hello',
                links: [{ text: 'Back', passageId: 'village-thomas-intro', cost: { seconds: 120 } }],
            };
            const fixedScreenItem = { ...screenItem, condition: { code: 'true' } };
            const patches = {
                start: { description: 'Waking up', nextPassageId: 'village-thomas-intro' },
                screen: { title: 'A new screen', image: 'A hunter at the edge of the forest', body: [screenItem] },
                linear: {
                    title: 'A new walk',
                    image: 'A hunter on a forest path',
                    body: 'Walking',
                    nextPassageId: 'village-thomas-intro',
                },
                redirect: { body: [{ condition: { code: 'true' }, redirect: 'village-thomas-intro' }] },
                finish: { nextPassageId: 'kingdom-thomas-visit' },
            };
            const patch = patches[type];
            res = await t.put(`/api/stories/example/passages/${id}`, { version: res.body.version, ...patch });
            if (type === 'screen') {
                // `s` is not a parameter of the generated passage
                expect(res.status).toBe(422);
                res = await t.get(`/api/stories/example/passages/${id}`);
                res = await t.put(`/api/stories/example/passages/${id}`, {
                    version: res.body.version,
                    ...patch,
                    body: [fixedScreenItem],
                });
            }
            expect(res.status, JSON.stringify(res.body)).toBe(200);
            expect(res.body).toMatchObject(type === 'screen' ? { ...patch, body: [fixedScreenItem] } : patch);
            await expectHealthy();

            const listed = (await t.get('/api/stories/example/chapters/village/passages')).body;
            expect(listed.edges).toContainEqual(
                expect.objectContaining({
                    from: id,
                    to: type === 'finish' ? 'kingdom-thomas-visit' : 'village-thomas-intro',
                    resolved: true,
                })
            );

            res = await t.del(`/api/stories/example/passages/${id}`, { version: res.body.version });
            expect(res.status).toBe(200);
            expect(exists(`data/chapters/village/thomas.passages/${localId}.ts`)).toBe(false);
            expect(await read('data/chapters/village/village.passages.ts')).not.toContain(id);
            await expectHealthy();
        }
        await expectTsc();
    }, 60_000);

    it('changes the type of a passage: drops the fields of the old type and writes the new ones', async () => {
        const file = 'data/chapters/village/thomas.passages/forest.ts';
        const url = '/api/stories/example/passages/village-thomas-forest';
        const forest = (await t.get(url)).body;
        let res = await t.put(url, {
            version: forest.version,
            type: 'linear',
            docComment: 'Thomas walks on.',
            title: 'Forest',
            image: forest.image,
            body: 'Thomas walks through the forest.',
            nextPassageId: 'village-thomas-intro',
            execute: forest.execute,
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body).toMatchObject({
            type: 'linear',
            docComment: 'Thomas walks on.',
            title: 'Forest',
            image: forest.image,
            body: 'Thomas walks through the forest.',
            nextPassageId: 'village-thomas-intro',
            execute: forest.execute,
        });
        let text = await read(file);
        expect(text).toContain("type: 'linear',");
        expect(text).toContain("body: _('Thomas walks through the forest.'),");
        expect(text).toContain("nextPassageId: 'village-thomas-intro',");
        expect(text).toContain('/** Annie gets healed when she is weak. */');
        expect(text).not.toContain('links');
        await expectHealthy();
        await expectTsc();

        res = await t.put(url, {
            version: res.body.version,
            type: 'redirect',
            body: [{ condition: { code: 's.time.s < 10' }, redirect: 'village-thomas-intro' }],
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body).toMatchObject({
            type: 'redirect',
            body: [{ condition: { code: 's.time.s < 10' }, redirect: 'village-thomas-intro' }],
        });
        expect(res.body.title).toBeUndefined();
        text = await read(file);
        expect(text).toContain("type: 'redirect',");
        expect(text).not.toMatch(/title|image|nextPassageId|walks through/);
        await expectHealthy();
        await expectTsc();
    }, 60_000);

    it('refuses a type change that leaves a field the new type requires unset', async () => {
        const url = '/api/stories/example/passages/village-thomas-intro';
        const intro = (await t.get(url)).body;
        const res = await t.put(url, { version: intro.version, type: 'linear', title: 'Intro', image: '' });
        expect(res.status).toBe(400);
        expect(res.body.message).toContain('"body"');
        expect((await t.put(url, { version: intro.version, type: 'nope' })).status).toBe(400);
    });

    it('refuses bad ids, duplicates, unknown characters and referenced deletes', async () => {
        expect(
            (
                await t.post('/api/stories/example/chapters/village/passages', {
                    characterId: 'thomas',
                    localId: 'a-b',
                    type: 'screen',
                })
            ).status
        ).toBe(400);
        expect(
            (
                await t.post('/api/stories/example/chapters/village/passages', {
                    characterId: 'thomas',
                    localId: 'intro',
                    type: 'screen',
                })
            ).status
        ).toBe(409);
        expect(
            (
                await t.post('/api/stories/example/chapters/village/passages', {
                    characterId: 'annie',
                    localId: 'x',
                    type: 'screen',
                })
            ).status
        ).toBe(400);
        expect(
            (
                await t.post('/api/stories/example/chapters/village/passages', {
                    characterId: 'thomas',
                    localId: 'x',
                    type: 'nope',
                })
            ).status
        ).toBe(400);
        const forest = (await t.get('/api/stories/example/passages/village-thomas-forest')).body;
        const res = await t.del('/api/stories/example/passages/village-thomas-forest', { version: forest.version });
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('referenced');
        expect(res.body.references).toEqual([
            expect.objectContaining({
                file: 'data/chapters/village/thomas.passages/intro.ts',
                passageId: 'village-thomas-intro',
                text: "passageId: 'village-thomas-forest',",
            }),
        ]);
    });
});

describe('chapters', () => {
    it('creates, edits, fills and deletes a chapter; one event per operation', async () => {
        t.events.length = 0;
        let res = await t.post('/api/stories/example/chapters', {
            chapterId: 'harbor',
            title: 'Harbor',
            description: 'A port',
            location: 'village',
            timeRange: { start: '6.1. 8:00', end: '7.1. 8:00' },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(t.events).toEqual([expect.objectContaining({ kind: 'chapter', id: 'harbor', op: 'created' })]);
        expect(t.events[0].version).toBe(res.body.version);
        expect(await read('data/chapters/harbor/harbor.chapter.ts')).toContain(
            "title: _('Harbor'),\n    description: _('A port'),"
        );
        expect(await read('data/register.ts')).toContain("harbor: () => import('./chapters/harbor/harbor.passages')");
        expect(await read('data/TWorldState.ts')).toContain(
            "harbor: { ref: TChapter<'harbor'> } & THarborChapterData;"
        );
        expect((await t.get('/api/stories/example/project')).body.chapters.map((c: { id: string }) => c.id)).toContain(
            'harbor'
        );
        await expectHealthy();
        await expectTsc();

        res = await t.put('/api/stories/example/chapters/harbor', {
            version: res.body.version,
            title: 'Harbor town',
            timeRange: { start: '6.1. 9:00', end: { code: "Time.fromString('8.1. 8:00')" } },
            children: [{ condition: 'always', chapterId: 'wedding' }],
            init: { boats: 3, names: ['a', 'b'] },
            dataType: { name: 'THarborChapterData', code: '{ boats: number; names: string[] }' },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body).toMatchObject({
            title: 'Harbor town',
            timeRange: { start: '6.1. 9:00', end: '8.1. 8:00' },
            children: [{ condition: 'always', chapterId: 'wedding' }],
            init: { boats: 3, names: ['a', 'b'] },
        });
        const chapterText = await read('data/chapters/harbor/harbor.chapter.ts');
        expect(chapterText).toContain("title: _('Harbor town'),");

        res = await t.put('/api/stories/example/chapters/harbor', {
            version: res.body.version,
            title: { code: "_('Harbor')" },
            description: { code: '_(String(2))' },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body).toMatchObject({ title: 'Harbor', description: { code: '_(String(2))' } });
        expect(await read('data/chapters/harbor/harbor.chapter.ts')).toContain(
            "title: _('Harbor'),\n    description: _(String(2)),"
        );
        expect(chapterText).toContain("import { weddingChapter } from '../wedding/wedding.chapter';");
        expect(chapterText).toContain('chapter: weddingChapter');

        res = await t.post('/api/stories/example/chapters/harbor/triggers', {
            triggerId: 'storm',
            name: 'Storm',
            time: '6.1. 12:00',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect((await t.get('/api/stories/example/chapters/harbor')).body.triggerIds).toEqual(['storm']);

        res = await t.post('/api/stories/example/chapters/harbor/characters', {
            characterId: 'annie',
            startPassageLocalId: 'dock',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(res.body.characters).toEqual([
            { characterId: 'annie', passageCount: 1, passageIds: ['harbor-annie-dock'] },
        ]);
        res = await t.post('/api/stories/example/chapters/harbor/passages', {
            characterId: 'annie',
            localId: 'ship',
            type: 'linear',
        });
        expect(res.status).toBe(201);
        await expectHealthy();
        await expectTsc();

        res = await t.post('/api/stories/example/chapters/harbor/passages', {
            characterId: 'annie',
            localId: 'pier',
            type: 'redirect',
        });
        expect(res.status).toBe(201);
        res = await t.put('/api/stories/example/passages/harbor-annie-pier', {
            version: res.body.version,
            body: [{ condition: { code: 'true' }, redirect: 'harbor-annie-dock' }],
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.body[0].redirect).toBe('harbor-annie-dock');

        const annie = (await t.get('/api/stories/example/entities/characters/annie')).body;
        res = await t.put('/api/stories/example/entities/characters/annie', {
            version: annie.version,
            startPassageId: 'harbor-annie-dock',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        let chapter = (await t.get('/api/stories/example/chapters/harbor')).body;
        res = await t.del('/api/stories/example/chapters/harbor', { version: chapter.version });
        expect(res.status).toBe(409);
        expect(res.body.references).toEqual([expect.objectContaining({ file: 'data/characters/annie.ts' })]);
        res = await t.put('/api/stories/example/entities/characters/annie', {
            version: (await t.get('/api/stories/example/entities/characters/annie')).body.version,
            startPassageId: 'kingdom-annie-intro',
        });
        expect(res.status).toBe(200);

        t.events.length = 0;
        chapter = (await t.get('/api/stories/example/chapters/harbor')).body;
        res = await t.del('/api/stories/example/chapters/harbor', { version: chapter.version });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(t.events).toEqual([
            { kind: 'chapter', id: 'harbor', chapterId: 'harbor', version: null, op: 'deleted' },
        ]);
        expect(exists('data/chapters/harbor')).toBe(false);
        expect(await read('data/register.ts')).not.toContain('harbor');
        expect(await read('data/TWorldState.ts')).not.toContain('arbor');
        expect((await t.get('/api/stories/example/chapters/harbor')).status).toBe(404);
        await expectHealthy();
        await expectTsc();
    }, 60_000);

    it('reads, adds, changes and removes the doc comment above the chapter object', async () => {
        const file = 'data/chapters/kingdom/kingdom.chapter.ts';
        const url = '/api/stories/example/chapters/kingdom';
        const original = await read(file);
        const declaration = "export const kingdomChapter: TChapter<'kingdom'> = {";
        const before = (await t.get(url)).body;
        expect(before.docComment).toBe('');
        const put = async (patch: Record<string, unknown>) => {
            const current = (await t.get(url)).body;
            const res = await t.put(url, { version: current.version, ...patch });
            expect(res.status, JSON.stringify(res.body)).toBe(200);
            return res.body;
        };

        let dto = await put({ docComment: 'The royal court prepares for war.' });
        expect(dto.docComment).toBe('The royal court prepares for war.');
        expect(dto.description).toBe(before.description);
        expect(dto.version).not.toBe(before.version);
        expect(await read(file)).toBe(
            original.replace(declaration, `/** The royal court prepares for war. */\n${declaration}`)
        );

        dto = await put({ docComment: 'The court prepares.\nThe king falls ill.' });
        expect(dto.docComment).toBe('The court prepares.\nThe king falls ill.');
        expect(await read(file)).toBe(
            original.replace(declaration, `/**\n * The court prepares.\n * The king falls ill.\n */\n${declaration}`)
        );

        dto = await put({ location: before.location });
        expect(dto.docComment).toBe('The court prepares.\nThe king falls ill.');

        dto = await put({ docComment: '' });
        expect(dto.docComment).toBe('');
        expect(await read(file)).toBe(original);
        await expectHealthy();
    }, 60_000);

    it('edits a chapter in place, keeping the rest of the file', async () => {
        const before = await read('data/chapters/kingdom/kingdom.chapter.ts');
        const kingdom = (await t.get('/api/stories/example/chapters/kingdom')).body;
        const res = await t.put('/api/stories/example/chapters/kingdom', {
            version: kingdom.version,
            timeRange: { start: '3.1. 8:00', end: '5.1. 8:00' },
        });
        expect(res.status).toBe(200);
        expect(await read('data/chapters/kingdom/kingdom.chapter.ts')).toBe(
            before.replace("start: Time.fromString('2.1. 8:00')", "start: Time.fromString('3.1. 8:00')")
        );
        const wedding = (await t.get('/api/stories/example/chapters/wedding')).body;
        const r2 = await t.put('/api/stories/example/chapters/wedding', {
            version: wedding.version,
            timeRange: { start: '5.1. 10:00', end: '6.1. 8:00' },
        });
        expect(r2.status).toBe(200);
        expect(await read('data/chapters/wedding/wedding.chapter.ts')).toContain(
            "TimeRange.fromString('5.1. 10:00', '6.1. 8:00')"
        );
        expect(
            (
                await t.put('/api/stories/example/chapters/kingdom', {
                    version: res.body.version,
                    children: [{ condition: 'x', chapterId: 'nope' }],
                })
            ).status
        ).toBe(400);
        expect(
            (await t.put('/api/stories/example/chapters/kingdom', { version: res.body.version, location: 'moon' }))
                .status
        ).toBe(422);
        expect(
            (
                await t.put('/api/stories/example/chapters/kingdom', {
                    version: res.body.version,
                    chapterId: 'x',
                    nonsense: 1,
                })
            ).status
        ).toBe(400);
        expect(
            (
                await t.post('/api/stories/example/chapters', {
                    chapterId: 'village',
                    title: 'x',
                    location: 'village',
                    timeRange: { start: '1.1. 0:00', end: '2.1. 0:00' },
                })
            ).status
        ).toBe(409);
        expect(
            (
                await t.post('/api/stories/example/chapters', {
                    chapterId: 'a-b',
                    title: 'x',
                    location: 'village',
                    timeRange: { start: '1.1. 0:00', end: '2.1. 0:00' },
                })
            ).status
        ).toBe(400);
        await expectTsc();
    }, 60_000);

    it('adds and removes a character in village (409 while referenced from outside)', async () => {
        let village = (await t.get('/api/stories/example/chapters/village')).body;
        expect(
            (await t.post('/api/stories/example/chapters/village/characters', { characterId: 'thomas' })).status
        ).toBe(409);
        expect(
            (await t.post('/api/stories/example/chapters/village/characters', { characterId: 'nobody' })).status
        ).toBe(400);

        t.events.length = 0;
        let res = await t.post('/api/stories/example/chapters/village/characters', { characterId: 'annie' });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(t.events).toHaveLength(1);
        expect(res.body.characters).toContainEqual({
            characterId: 'annie',
            passageCount: 1,
            passageIds: ['village-annie-intro'],
        });
        const passagesText = await read('data/chapters/village/village.passages.ts');
        expect(passagesText).toContain("export type TVillageAnniePassageId = 'village-annie-intro';");
        expect(passagesText).toContain(
            'export type TVillagePassageId = TVillageThomasPassageId | TVillageAnniePassageId;'
        );
        // thomas has an `intro` too
        expect(passagesText).toContain("import { introPassage as annieIntroPassage } from './annie.passages/intro';");
        expect(passagesText).toContain("'village-annie-intro': annieIntroPassage,");
        expect(exists('data/chapters/village/annie.passages/intro.ts')).toBe(true);
        await expectHealthy();
        await expectTsc();

        res = await t.post('/api/stories/example/chapters/village/passages', {
            characterId: 'annie',
            localId: 'well',
            type: 'finish',
        });
        expect(res.status).toBe(201);
        const other = (
            await t.post('/api/stories/example/chapters/kingdom/passages', {
                characterId: 'annie',
                localId: 'leave',
                type: 'finish',
            })
        ).body;
        res = await t.put('/api/stories/example/passages/kingdom-annie-leave', {
            version: other.version,
            nextPassageId: 'village-annie-well',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);

        village = (await t.get('/api/stories/example/chapters/village')).body;
        expect(village.characters.find((c: { characterId: string }) => c.characterId === 'annie').passageCount).toBe(2);
        const before = await snapshot(t.project.root);
        res = await t.del('/api/stories/example/chapters/village/characters/annie', { version: village.version });
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('referenced');
        expect(res.body.references).toEqual([
            expect.objectContaining({
                file: 'data/chapters/kingdom/annie.passages/leave.ts',
                passageId: 'kingdom-annie-leave',
            }),
        ]);
        expect(changedFiles(before, await snapshot(t.project.root))).toEqual([]);
        expect((await t.del('/api/stories/example/chapters/village/characters/annie', { version: 'x' })).status).toBe(
            409
        );

        const leave = (await t.get('/api/stories/example/passages/kingdom-annie-leave')).body;
        expect(
            (await t.del('/api/stories/example/passages/kingdom-annie-leave', { version: leave.version })).status
        ).toBe(200);

        await writeFile(
            path.join(t.project.root, 'data/chapters/village/village.layout.json'),
            JSON.stringify({
                passages: { 'village-annie-intro': { x: 1, y: 2 }, 'village-thomas-intro': { x: 3, y: 4 } },
            })
        );
        village = (await t.get('/api/stories/example/chapters/village')).body;
        t.events.length = 0;
        res = await t.del('/api/stories/example/chapters/village/characters/annie', { version: village.version });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(t.events).toHaveLength(1);
        expect(res.body.characters.map((c: { characterId: string }) => c.characterId)).toEqual(['thomas']);
        expect(exists('data/chapters/village/annie.passages')).toBe(false);
        const after = await read('data/chapters/village/village.passages.ts');
        expect(after).not.toContain('Annie');
        expect(after).not.toContain('annie');
        const layout = JSON.parse(await read('data/chapters/village/village.layout.json'));
        expect(layout.passages).toEqual({ 'village-thomas-intro': { x: 3, y: 4 } });
        await expectHealthy();
        await expectTsc();

        // thomas's startPassageId is in village
        village = (await t.get('/api/stories/example/chapters/village')).body;
        res = await t.del('/api/stories/example/chapters/village/characters/thomas', { version: village.version });
        expect(res.status).toBe(409);
        expect(res.body.references).toContainEqual(expect.objectContaining({ file: 'data/characters/thomas.ts' }));
    }, 60_000);

    it('restores village.passages.ts byte for byte after add + remove', async () => {
        const before = await snapshot(t.project.root);
        let res = await t.post('/api/stories/example/chapters/village/characters', { characterId: 'annie' });
        expect(res.status).toBe(201);
        res = await t.del('/api/stories/example/chapters/village/characters/annie', { version: res.body.version });
        expect(res.status).toBe(200);
        expect(changedFiles(before, await snapshot(t.project.root))).toEqual([]);
    });
});

describe('triggers', () => {
    it('creates, updates and deletes a trigger', async () => {
        let res = await t.post('/api/stories/example/chapters/kingdom/triggers', {
            triggerId: 'coronation',
            name: 'Coronation',
            time: '4.1. 12:00',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(res.body).toMatchObject({
            triggerId: 'coronation',
            chapterId: 'kingdom',
            name: 'Coronation',
            time: '4.1. 12:00',
        });
        expect(await read('data/chapters/kingdom/kingdom.chapter.ts')).toContain('triggers: [coronationTrigger]');
        expect(
            (
                await t.post('/api/stories/example/chapters/village/triggers', {
                    triggerId: 'coronation',
                    name: 'x',
                    time: '1.1. 0:00',
                })
            ).status
        ).toBe(409);
        await expectTsc();

        res = await t.put('/api/stories/example/triggers/coronation', {
            version: res.body.version,
            name: 'The coronation',
            time: '4.1. 13:00',
            condition: { code: '() => Math.random() > 0.5' },
            action: { code: "() => {\n    console.log('crowned');\n}" },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body).toMatchObject({
            name: 'The coronation',
            time: '4.1. 13:00',
            condition: { code: '() => Math.random() > 0.5' },
        });
        expect(
            (
                await t.put('/api/stories/example/triggers/coronation', {
                    version: res.body.version,
                    condition: { code: '() => 5' },
                })
            ).status
        ).toBe(422);

        // lives in another file, so its version is independent
        const village = (await t.get('/api/stories/example/triggers/nobleHouseRobbery')).body;
        expect(
            (
                await t.put('/api/stories/example/triggers/nobleHouseRobbery', {
                    version: village.version,
                    name: 'Robbery',
                })
            ).status
        ).toBe(200);

        res = await t.del('/api/stories/example/triggers/coronation', { version: res.body.version });
        expect(res.status).toBe(200);
        expect(await read('data/chapters/kingdom/kingdom.chapter.ts')).toContain('triggers: []');
        expect(await read('data/chapters/kingdom/kingdom.chapter.ts')).not.toContain('coronation');
        expect(await read('data/chapters/kingdom/triggers.ts')).not.toContain('coronation');
        expect((await t.get('/api/stories/example/triggers/coronation')).status).toBe(404);
        await expectTsc();
    }, 60_000);
});

describe('entities', () => {
    it('adds a location to a story with an unregistered location file', async () => {
        await writeFile(
            path.join(t.project.root, 'data/locations/home.location.ts'),
            "import type { Location } from '@story/types';\n\nexport const homeLocation: Location<'home'> = {\n    id: 'home',\n    name: 'Home',\n    description: '',\n    localCharacters: [],\n    init: {},\n};\n"
        );
        const res = await t.post('/api/stories/example/entities/locations', {
            id: 'village_herbalist',
            name: 'Herbalist',
            description: '',
            localCharacters: [],
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
    });

    it('creates, updates and deletes characters, npcs and locations', async () => {
        let res = await t.post('/api/stories/example/entities/characters', {
            id: 'bob',
            name: 'Bob',
            init: { health: 50, inventory: [{ id: 'gold', amount: 3 }] },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(res.body).toMatchObject({
            id: 'bob',
            file: 'data/characters/bob.ts',
            exportName: 'Bob',
            init: { health: 50 },
        });
        expect(await read('data/register.ts')).toContain('bob: Bob');
        expect(await read('data/TWorldState.ts')).toContain(
            "bob: { ref: Character<'bob'> } & TCharacterData & Partial<TBobCharacterData>;"
        );
        res = await t.put('/api/stories/example/entities/characters/bob', {
            version: res.body.version,
            description: 'A builder',
            dataType: { name: 'TBobCharacterData', code: '{ canBuild: boolean }' },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.dataType).toEqual({
            name: 'TBobCharacterData',
            code: '{ canBuild: boolean }',
            fields: [{ key: 'canBuild', type: { t: 'boolean' }, optional: false }],
        });
        const bad = await t.put('/api/stories/example/entities/characters/bob', {
            version: res.body.version,
            init: { ...res.body.init, health: 'full' },
        });
        expect(bad.status).toBe(422);
        expect(bad.body.diagnostics[0].field).toBe('init.health');
        expect((await t.post('/api/stories/example/entities/characters', { id: 'bob' })).status).toBe(409);

        res = await t.post('/api/stories/example/entities/npcs', {
            id: 'smith',
            name: 'Smith',
            description: 'Makes swords',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(res.body.file).toBe('data/npcs/Smith.ts');
        expect(await read('data/npcs/Smith.ts')).toContain("name: _('Smith'),\n    description: _('Makes swords'),");

        res = await t.post('/api/stories/example/entities/locations', {
            id: 'forest',
            name: 'Forest',
            localCharacters: [{ name: 'Owl', description: 'Wise' }],
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        const forestText = await read('data/locations/forest.location.ts');
        expect(forestText).toContain("name: _('Forest'),\n    description: _(''),");
        expect(forestText).toContain("{ name: _('Owl'), description: _('Wise') }");
        const village = (await t.get('/api/stories/example/entities/locations/village')).body;
        res = await t.put('/api/stories/example/entities/locations/village', {
            version: village.version,
            sublocations: ['forest'],
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.sublocations).toEqual(['forest']);
        await expectHealthy();
        await expectTsc();

        res = await t.put('/api/stories/example/maps/forest', {
            ...createDefaultMap('forest', { width: 2, height: 2 }),
            version: '',
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(exists('data/locations/forest.map.json')).toBe(true);

        // the sublocation (and its import) is cleared with the delete, and its map goes too
        const forest = (await t.get('/api/stories/example/entities/locations/forest')).body;
        res = await t.del('/api/stories/example/entities/locations/forest', { version: forest.version });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.cleared).toEqual([
            expect.objectContaining({
                file: 'data/locations/village.location.ts',
                resource: { kind: 'entity', id: 'locations/village' },
                path: 'sublocations.0',
                change: { op: 'removed' },
            }),
        ]);
        expect(await read('data/locations/village.location.ts')).not.toMatch(/forest/i);
        expect(exists('data/locations/forest.map.json')).toBe(false);
        // `location: 'village'` all over the story: the preview names every value it would clear
        res = await t.get('/api/stories/example/entities/locations/village/references');
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.blocking).toEqual([]);
        expect(res.body.cleared).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ file: 'data/characters/thomas.ts', path: 'init.location' }),
                expect.objectContaining({
                    file: 'data/chapters/village/village.chapter.ts',
                    path: 'location',
                    change: { op: 'set', value: 'kingdom' },
                }),
            ])
        );
        expect(exists('data/locations/village.location.ts')).toBe(true);
        // thomas has passage folders
        const thomas = (await t.get('/api/stories/example/entities/characters/thomas')).body;
        expect(
            (await t.del('/api/stories/example/entities/characters/thomas', { version: thomas.version })).status
        ).toBe(409);

        for (const [kind, id] of [
            ['characters', 'bob'],
            ['npcs', 'smith'],
        ]) {
            const e = (await t.get(`/api/stories/example/entities/${kind}/${id}`)).body;
            res = await t.del(`/api/stories/example/entities/${kind}/${id}`, { version: e.version });
            expect(res.status, JSON.stringify(res.body)).toBe(200);
        }
        expect(exists('data/characters/bob.ts')).toBe(false);
        expect(await read('data/register.ts')).not.toMatch(/bob|Bob|smith|Smith|forest/);
        expect(await read('data/TWorldState.ts')).not.toMatch(/bob|Bob|smith|Smith|forest|Forest/);
        await expectHealthy();
        await expectTsc();
    }, 60_000);

    it('creates, updates, moves and deletes items in the file their type picks', async () => {
        let res = await t.post('/api/stories/example/entities/items', {
            id: 'apple',
            type: 'food',
            name: 'Apple',
            props: { hungerValue: 3 },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(res.body).toMatchObject({
            source: 'foodInfo',
            file: 'data/items/foodInfo.ts',
            props: { hungerValue: 3 },
        });
        const bow0 = (await t.get('/api/stories/example/entities/items/bow')).body;
        const badBow = await t.put('/api/stories/example/entities/items/bow', {
            version: bow0.version,
            props: { ...bow0.props, damage: { code: 'undefinedThing' } },
        });
        expect(badBow.status).toBe(422);
        expect(badBow.body.diagnostics[0].field).toBe('props.damage');
        res = await t.post('/api/stories/example/entities/items', { id: 'rope', type: 'resource', name: 'Rope' });
        expect(res.status).toBe(201);
        expect(res.body.source).toBe('itemInfo');

        const bow = (await t.get('/api/stories/example/entities/items/bow')).body;
        res = await t.put('/api/stories/example/entities/items/bow', {
            version: bow.version,
            props: { ...bow.props, damage: 12, range: 30 },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.props).toEqual({ damage: 12, asd: { asd: 'asdas', time: false }, range: 30 });

        const rope = (await t.get('/api/stories/example/entities/items/rope')).body;
        res = await t.put('/api/stories/example/entities/items/rope', { version: rope.version, type: 'tool' });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body).toMatchObject({ source: 'toolInfo', type: 'tool', name: 'Rope' });
        expect(await read('data/items/itemInfo.ts')).not.toContain('rope');
        await expectTsc();

        // bow is in thomas's inventory: the entry goes with it
        const bow2 = (await t.get('/api/stories/example/entities/items/bow')).body;
        res = await t.del('/api/stories/example/entities/items/bow', { version: bow2.version });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.cleared).toEqual([
            expect.objectContaining({ file: 'data/characters/thomas.ts', path: 'init.inventory.0' }),
        ]);
        expect(await read('data/characters/thomas.ts')).toContain('inventory: []');
        // a passage's link cost names the axe in code
        const axe = (await t.get('/api/stories/example/entities/items/axe')).body;
        res = await t.del('/api/stories/example/entities/items/axe', { version: axe.version });
        expect(res.status).toBe(409);
        expect(res.body.references).toContainEqual(
            expect.objectContaining({ file: 'data/chapters/kingdom/annie.passages/palace.ts' })
        );
        for (const id of ['apple', 'rope']) {
            const e = (await t.get(`/api/stories/example/entities/items/${id}`)).body;
            expect((await t.del(`/api/stories/example/entities/items/${id}`, { version: e.version })).status).toBe(200);
        }
        expect((await t.get('/api/stories/example/entities/items/apple')).status).toBe(404);
        await expectTsc();
    }, 60_000);

    it('adds a missing name to an item on update', async () => {
        const file = path.join(t.project.root, 'data/items/itemInfo.ts');
        await writeFile(file, (await read('data/items/itemInfo.ts')).replace("name: _('Wood'),", ''));
        const wood = (await t.get('/api/stories/example/entities/items/wood')).body;
        expect(wood.name).toBe('wood');
        const res = await t.put('/api/stories/example/entities/items/wood', { version: wood.version, name: 'Timber' });
        expect(res.status).toBe(200);
        expect(res.body.name).toBe('Timber');
        expect(await read('data/items/itemInfo.ts')).toMatch(/wood: \{\s*name: _\('Timber'\),\s*type: 'resource'/);
    });

    it('reads an item description as text and writes it as translated text', async () => {
        const file = path.join(t.project.root, 'data/items/itemInfo.ts');
        await writeFile(
            file,
            (await read('data/items/itemInfo.ts')).replace(
                "name: _('Wood'),",
                "name: _('Wood'), description: _('Dry'),"
            )
        );
        const wood = (await t.get('/api/stories/example/entities/items/wood')).body;
        expect(wood.props.description).toBe('Dry');
        let res = await t.put('/api/stories/example/entities/items/wood', {
            version: wood.version,
            props: { ...wood.props, description: 'Freshly cut' },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        expect(res.body.props.description).toBe('Freshly cut');
        expect(await read('data/items/itemInfo.ts')).toContain("description: _('Freshly cut')");
        res = await t.post('/api/stories/example/entities/items', {
            id: 'plank',
            type: 'resource',
            name: 'Plank',
            props: { description: 'Flat' },
        });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        expect(await read('data/items/itemInfo.ts')).toContain("description: _('Flat')");
    });
});
