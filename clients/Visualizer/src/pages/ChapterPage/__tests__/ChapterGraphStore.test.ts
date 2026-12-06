import '@story/shared'; // installs the global `_`
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isCode } from '@story/protocol';
import { createMockModules } from '../../../test-utils/mockModules';
import { defined } from '../../../test-utils/narrow';
import type { ChapterModule } from '../../../modules/ChapterModule/ChapterModule';
import { ApiError } from '../../../core/http/ApiError';
import { ChapterGraphStore } from '../ChapterGraphStore';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { BOX, layeredLayout, placeMissing } from '../canvas/autoLayout';
import { buildGraph, ghostId } from '../canvas/buildGraph';
import { passageStyle } from '../canvas/nodeStyles';
import { mapDiagnostics, passageFieldPaths } from '../../../domain/diagnostics';
import { PassageEditorStore } from '../PassageEditor/PassageEditorStore';
import { saveEditorMode } from '../PassageEditor/editorMode';
import { getUiState } from '../../../core/uiState';

const setup = async (chapterId = 'village', saveDelayMs = 500) => {
    const { api, events, modules } = createMockModules();
    const ui = createTestStoreUi();
    const store = new ChapterGraphStore({ chapterId, modules, ui, saveDelayMs });
    const release = store.start();
    await vi.waitFor(() => expect(store.status).not.toBe('loading'));
    return { api, chapter: modules.chapter, events, store, ui, release };
};

// lets the mock's setTimeout(0) event dispatch and its refetches settle
const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.useRealTimers());

describe('buildGraph', () => {
    it('builds nodes, merges parallel links, marks self loops and adds ghosts for foreign targets', async () => {
        const { chapter } = createMockModules().modules;
        const { passages, edges } = await chapter.listPassages('kingdom');
        const g = buildGraph(passages, edges);

        expect(g.nodes.map((n) => n.id)).toEqual([
            'kingdom-annie-intro',
            'kingdom-annie-palace',
            'kingdom-thomas-visit',
        ]);
        expect(g.nodes.find((n) => n.id === 'kingdom-thomas-visit')?.selfLoop).toBe(true);
        expect(g.nodes.find((n) => n.id === 'kingdom-thomas-visit')?.title).toBe('visit');

        const back = g.edges.find((e) => e.from === 'kingdom-annie-palace');
        expect(back).toMatchObject({ to: 'kingdom-annie-intro', count: 2, kinds: ['link'] });
        // the conditional body item makes intro → palace conditional
        expect(g.edges.find((e) => e.from === 'kingdom-annie-intro')?.conditional).toBe(true);
        expect(g.edges.some((e) => e.from === e.to)).toBe(false);
        expect(g.ghosts).toEqual([]);
    });

    it('turns a dangling finish target into an unresolved ghost', async () => {
        const { chapter } = createMockModules().modules;
        const { passages, edges } = await chapter.listPassages('village');
        const g = buildGraph(passages, edges);
        expect(g.ghosts).toEqual([{ id: ghostId('village-thomas-'), passageId: 'village-thomas-', resolved: false }]);
        expect(g.edges.find((e) => e.from === 'village-thomas-cool')).toMatchObject({
            to: ghostId('village-thomas-'),
            kinds: ['next'],
            resolved: false,
        });
    });
});

describe('auto layout', () => {
    const nodes = ['a-x-intro', 'a-x-b', 'a-x-c', 'a-y-intro'].map((id) => ({ id, group: id.split('-')[1] }));
    const edges = [
        { from: 'a-x-intro', to: 'a-x-b' },
        { from: 'a-x-intro', to: 'a-x-c' },
        { from: 'a-x-c', to: 'a-x-intro' },
    ];

    it('lays passages out left to right by link distance, one band per character', () => {
        const p = layeredLayout(nodes, edges);
        expect(p['a-x-intro'].x).toBe(0);
        expect(p['a-x-b'].x).toBeGreaterThan(p['a-x-intro'].x);
        expect(p['a-x-b'].x).toBe(p['a-x-c'].x);
        expect(p['a-x-b'].y).not.toBe(p['a-x-c'].y);
        // the second character's band is below the first one
        expect(p['a-y-intro'].y).toBeGreaterThan(Math.max(p['a-x-b'].y, p['a-x-c'].y));
    });

    it('places a new passage next to a placed neighbour without overlapping', () => {
        const fixed = { 'a-x-intro': { x: 100, y: 100 }, 'a-x-b': { x: 370, y: 100 }, 'a-y-intro': { x: 0, y: 400 } };
        const added = placeMissing(nodes, edges, fixed);
        expect(Object.keys(added)).toEqual(['a-x-c']);
        expect(added['a-x-c'].x).toBe(370);
        expect(Math.abs(added['a-x-c'].y - 100)).toBeGreaterThanOrEqual(BOX.height);
    });

    it('gives every passage of a chapter without a layout file a distinct position', async () => {
        const { store } = await setup('village');
        const ids = store.graph.nodes.map((n) => n.id);
        expect(ids).toHaveLength(3);
        const points = ids.map((id) => store.positions[id]);
        expect(points.every(Boolean)).toBe(true);
        expect(new Set(points.map((p) => `${p.x},${p.y}`)).size).toBe(3);
        expect(store.layout?.version).toBe('');
        // the ghost of the dangling link is placed too
        expect(store.positions[ghostId('village-thomas-')]).toBeDefined();
    });
});

describe('ChapterGraphStore layout save', () => {
    it('debounces moves into one layout PUT and keeps the new version', async () => {
        vi.useFakeTimers();
        const { chapter, store } = await setup('village', 500);
        const spy = vi.spyOn(chapter, 'saveChapterLayout');

        store.setPosition('village-thomas-intro', { x: 10.4, y: 20 });
        vi.advanceTimersByTime(300);
        store.setPosition('village-thomas-forest', { x: 300, y: 20 });
        expect(store.saveStatus).toBe('pending');
        vi.advanceTimersByTime(300);
        expect(spy).not.toHaveBeenCalled();
        vi.advanceTimersByTime(250);
        await vi.runAllTimersAsync();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy.mock.calls[0][1]).toEqual({
            version: '',
            passages: { 'village-thomas-intro': { x: 10, y: 20 }, 'village-thomas-forest': { x: 300, y: 20 } },
        });
        expect(store.saveStatus).toBe('saved');
        const saved = await chapter.getChapterLayout('village');
        expect(store.layout?.version).toBe(saved.version);
        expect(saved.passages['village-thomas-intro']).toEqual({ x: 10, y: 20 });
    });

    it('on 409 stale takes the file on disk, lays its own moves over it and saves again', async () => {
        const { chapter, store } = await setup('village', 10);
        // another tab writes the layout first
        await chapter.saveChapterLayout('village', {
            version: '',
            passages: { 'village-thomas-cool': { x: 5, y: 5 } },
        });
        store.setPosition('village-thomas-intro', { x: 1, y: 2 });
        await store.flushLayout();
        const disk = await chapter.getChapterLayout('village');
        expect(disk.passages).toEqual({
            'village-thomas-cool': { x: 5, y: 5 },
            'village-thomas-intro': { x: 1, y: 2 },
        });
        expect(store.saveStatus).toBe('saved');
    });

    it('keeps the moves after a failed save and writes them on release', async () => {
        const { chapter, store, release } = await setup('village', 10_000);
        const spy = vi.spyOn(chapter, 'saveChapterLayout').mockRejectedValueOnce(new Error('disk full'));
        store.setPosition('village-thomas-intro', { x: 3, y: 4 });
        await store.flushLayout();
        expect(store.saveStatus).toBe('error');
        expect(store.saveError).toBe('disk full');

        release();
        await vi.waitFor(() => expect(store.saveStatus).toBe('saved'));
        expect(spy).toHaveBeenCalledTimes(2);
        expect((await chapter.getChapterLayout('village')).passages['village-thomas-intro']).toEqual({ x: 3, y: 4 });
    });

    it('refreshes the layout in place on a change event, keeping unsaved moves', async () => {
        const { chapter, store, release } = await setup('village', 10_000);
        store.setPosition('village-thomas-intro', { x: 1, y: 1 });
        // another client writes the file (the mock marks it as our own save, so refetch by hand)
        await chapter.saveChapterLayout('village', {
            version: '',
            passages: { 'village-thomas-forest': { x: 9, y: 9 } },
        });
        await store.refetchLayout();
        expect(store.layout?.passages).toEqual({
            'village-thomas-forest': { x: 9, y: 9 },
            'village-thomas-intro': { x: 1, y: 1 },
        });
        release();
    });
});

describe('ChapterGraphStore characters', () => {
    it('summarises the remove-character confirmation with the passage count', async () => {
        const { store } = await setup('kingdom');
        const annie = store.actions.removeCharacterSummary('annie');
        expect(annie).toMatchObject({ name: 'Annie', chapterTitle: 'Kingdom Chapter', passageCount: 2 });
        expect(annie.message).toBe('Remove Annie from Kingdom Chapter? This deletes 2 passages.');
        expect(store.actions.removeCharacterSummary('thomas').message).toBe(
            'Remove Thomas from Kingdom Chapter? This deletes 1 passage.'
        );
    });

    it('removes a character and its passages, or reports the references on 409', async () => {
        const { chapter, store, ui } = await setup('kingdom');

        // annie's palace now links to thomas's visit: removing thomas must be refused
        const palace = await chapter.getPassage('kingdom-annie-palace');
        if (palace.type !== 'screen' || isCode(palace.body)) throw new Error('Expected a screen passage with items');
        const body = structuredClone(palace.body);
        const links = body[0].links;
        if (!Array.isArray(links)) throw new Error('Expected a link list');
        links.push({ text: 'x', passageId: 'kingdom-thomas-visit' });
        await chapter.updatePassage(palace.passageId, { version: palace.version, body });
        await store.refetchAll();

        const refused = await store.actions.removeCharacter('thomas');
        expect(refused.status).toBe('referenced');
        expect(ui.showReferences).toHaveBeenCalledTimes(1);
        const [shown] = vi.mocked(ui.showReferences).mock.calls[0];
        expect(shown.title).toBe('Thomas is still referenced');
        expect(shown.references.map((r) => r.passageId)).toEqual(['kingdom-annie-palace']);
        expect(ui.alert).not.toHaveBeenCalled();
        expect(store.passages.some((p) => p.characterId === 'thomas')).toBe(true);

        expect((await store.actions.removeCharacter('annie')).status).toBe('ok');
        expect(store.chapterCharacters.map((c) => c.id)).toEqual(['thomas']);
        expect(store.passages.map((p) => p.passageId)).toEqual(['kingdom-thomas-visit']);
    });

    it('adds a character, offers only the ones not in the chapter, and selects the start passage', async () => {
        const { store } = await setup('village');
        expect(store.availableCharacters.map((c) => c.id)).toEqual(['annie']);
        await store.actions.addCharacter('annie', 'start');
        expect(store.availableCharacters).toEqual([]);
        expect(store.passages.map((p) => p.passageId)).toContain('village-annie-start');
        expect(store.selectedId).toBe('village-annie-start');
        expect(store.positions['village-annie-start']).toBeDefined();
    });

    it('creates and deletes a passage', async () => {
        const { store } = await setup('village');
        await store.actions.createPassage({ characterId: 'thomas', localId: 'lake', type: 'linear' });
        expect(store.selectedId).toBe('village-thomas-lake');
        expect(store.chapterCharacters[0].passageCount).toBe(4);
        saveEditorMode('village-thomas-lake', 'full');
        expect((await store.actions.deletePassage('village-thomas-lake')).status).toBe('ok');
        expect(store.passages.map((p) => p.passageId)).not.toContain('village-thomas-lake');
        expect(store.selectedId).toBeNull();
        expect(getUiState('passageEditorMode:village-thomas-lake', null)).toBeNull();
    });

    it('asks before deleting, and shows the references instead of deleting a linked passage', async () => {
        const { store, ui } = await setup('village');
        vi.mocked(ui.confirm).mockResolvedValueOnce(false);
        await store.actions.confirmDeletePassage('village-thomas-forest');
        expect(store.passages.map((p) => p.passageId)).toContain('village-thomas-forest');

        await store.actions.confirmDeletePassage('village-thomas-forest');
        expect(ui.confirm).toHaveBeenCalledTimes(2);
        expect(ui.showReferences).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'village-thomas-forest is still referenced',
                message: 'Nothing was deleted. These places still link to it:',
            })
        );
        expect(store.passages.map((p) => p.passageId)).toContain('village-thomas-forest');
    });

    it('reloads the passages and alerts when the passage changed on disk', async () => {
        const { chapter, store, ui } = await setup('village');
        vi.spyOn(chapter, 'deletePassage').mockRejectedValueOnce(new ApiError(409, { error: 'stale' }));
        const refetch = vi.spyOn(chapter, 'listPassages');

        const result = await store.actions.deletePassage('village-thomas-forest');
        expect(result.status).toBe('stale');
        expect(refetch).toHaveBeenCalled();
        expect(ui.alert).toHaveBeenCalledWith('stale (409)', 'Could not delete village-thomas-forest');
        expect(ui.showReferences).not.toHaveBeenCalled();
        expect(store.passages.map((p) => p.passageId)).toContain('village-thomas-forest');
    });
});

describe('passage editor', () => {
    const introOf = (chapter: ChapterModule) => chapter.getPassage('village-thomas-intro');

    it('maps 422 diagnostics to fields by their path, the rest to the top', async () => {
        const { modules } = createMockModules();
        const { chapter } = modules;
        const intro = await introOf(chapter);
        const fields = passageFieldPaths(intro);
        expect(fields.has('body.0.links.0.cost.time')).toBe(true);

        const d = (field?: string) => ({ file: intro.file, line: 1, column: 1, message: field ?? 'none', field });
        const index = mapDiagnostics(
            [d('title'), d('body.0.links.0.cost.time.seconds'), d('body.0.links.7.text'), d('zzz'), d()],
            fields
        );
        expect([...index.byField.keys()]).toEqual(['title', 'body.0.links.0.cost.time', 'body.0.links']);
        expect(index.unmapped.map((x) => x.message)).toEqual(['zzz', 'none']);
    });

    it('sends only the changed fields and shows 422 diagnostics next to them', async () => {
        const { modules } = createMockModules();
        const { chapter } = modules;
        const intro = await introOf(chapter);
        const diagnostics = [
            { file: intro.file, line: 20, column: 5, message: 'Type error', field: 'body.0.links.0.cost' },
            { file: intro.file, line: 1, column: 1, message: 'Somewhere else' },
        ];
        const update = vi
            .spyOn(chapter, 'updatePassage')
            .mockRejectedValueOnce(new ApiError(422, { error: 'invalid', diagnostics }));
        const editor = new PassageEditorStore({ passage: intro, modules });
        editor.edit((d) => {
            if (d.type === 'screen' && Array.isArray(d.body) && Array.isArray(d.body[0].links)) {
                d.body[0].links[0].cost = { code: 'DeltaTime.fromMin(' };
            }
        });
        expect(Object.keys(editor.patch)).toEqual(['body']);

        expect(await editor.save()).toBe(false);
        expect(update.mock.calls[0][1]).toMatchObject({ version: intro.version, body: expect.any(Array) });
        expect(update.mock.calls[0][1]).not.toHaveProperty('title');
        expect(editor.diagnosticIndex.byField.get('body.0.links.0.cost')?.[0].message).toBe('Type error');
        expect(editor.diagnosticIndex.unmapped.map((x) => x.message)).toEqual(['Somewhere else']);
        expect(editor.dirty).toBe(true);

        // second try goes through to the mock
        expect(await editor.save()).toBe(true);
        expect(editor.dirty).toBe(false);
        expect(editor.resource.diagnostics).toEqual([]);
    });

    it('reads execute with its description, maps its diagnostics and removes it with null', async () => {
        const { modules } = createMockModules();
        const { chapter } = modules;
        const forest = await chapter.getPassage('village-thomas-forest');
        expect(forest.execute).toEqual({
            code: expect.stringContaining('health += 50'),
            description: 'Annie gets healed when she is weak.',
        });
        expect(passageFieldPaths(forest).has('execute')).toBe(true);
        const update = vi.spyOn(chapter, 'updatePassage');
        const editor = new PassageEditorStore({ passage: forest, modules });
        editor.edit((d) => {
            delete d.execute;
        });
        expect(editor.patch).toEqual({ execute: null });
        expect(await editor.save()).toBe(true);
        expect(update.mock.calls[0][1]).toMatchObject({ execute: null });
        expect((await chapter.getPassage('village-thomas-forest')).execute).toBeUndefined();
    });

    it('handles 409 stale with reload / keep mine', async () => {
        const { modules } = createMockModules();
        const { chapter } = modules;
        const intro = await introOf(chapter);
        const editor = new PassageEditorStore({ passage: intro, modules });
        editor.edit((d) => d.type === 'screen' && (d.title = 'Mine'));
        // someone else edits the file
        const theirs = await chapter.updatePassage(intro.passageId, { version: intro.version, image: 'wolf' });

        expect(await editor.save()).toBe(false);
        expect(editor.resource.stale?.current?.version).toBe(theirs.version);
        expect(await editor.resource.keepMine()).toBe(true);
        const disk = await chapter.getPassage(intro.passageId);
        expect(disk).toMatchObject({ title: 'Mine', image: 'wolf' });

        editor.edit((d) => d.type === 'screen' && (d.title = 'Draft'));
        const again = await chapter.updatePassage(intro.passageId, { version: disk.version, title: 'Disk' });
        editor.onExternal(again);
        expect(editor.resource.stale).not.toBeNull();
        editor.resource.reload();
        expect(editor.draft.type === 'screen' && editor.draft.title).toBe('Disk');
        expect(editor.dirty).toBe(false);
    });

    it('restores unsaved input after a page reload, rebased or as a conflict', async () => {
        const { modules } = createMockModules();
        const { chapter } = modules;
        const intro = await introOf(chapter);
        const editor = new PassageEditorStore({ passage: intro, modules });
        editor.edit((d) => d.type === 'screen' && (d.title = 'Mine'));

        const same = new PassageEditorStore({ passage: intro, modules });
        expect(same.draft.type === 'screen' && same.draft.title).toBe('Mine');
        expect(same.resource.restored).toBe(false);
        expect(same.resource.stale).toBeNull();

        const theirs = await chapter.updatePassage(intro.passageId, { version: intro.version, image: 'wolf' });
        const rebased = new PassageEditorStore({ passage: theirs, modules });
        expect(rebased.draft).toMatchObject({ title: 'Mine', image: 'wolf' });
        expect(rebased.resource.restored).toBe(true);
        expect(rebased.resource.stale).toBeNull();
        expect(rebased.patch).toEqual({ title: 'Mine' });

        const conflicting = await chapter.updatePassage(intro.passageId, { version: theirs.version, title: 'Theirs' });
        const reloaded = new PassageEditorStore({ passage: conflicting, modules });
        expect(reloaded.draft).toMatchObject({ title: 'Mine', image: 'wolf' });
        expect(reloaded.resource.stale?.current?.version).toBe(conflicting.version);
        expect(reloaded.resource.restored).toBe(false);

        reloaded.discard();
        const discarded = new PassageEditorStore({ passage: conflicting, modules });
        expect(discarded.draft).toMatchObject({ title: 'Theirs' });
        expect(discarded.dirty).toBe(false);
    });

    it('follows live changes of the open passage through the story events when clean', async () => {
        const { api, chapter, store, release } = await setup('village');
        store.openEditor('village-thomas-forest');
        const before = store.editor?.base.version;
        const current = await chapter.getPassage('village-thomas-forest');
        // an external edit (the author's editor): new content + a foreign change event
        await chapter.updatePassage(current.passageId, { version: current.version, title: 'Deep forest' });
        api.simulateExternalChange('passage', 'village-thomas-forest');
        await settle();
        expect(store.editor?.base.version).not.toBe(before);
        expect(store.editor?.draft.type === 'screen' && store.editor.draft.title).toBe('Deep forest');
        expect(store.graph.nodes.find((n) => n.id === 'village-thomas-forest')?.title).toBe('Deep forest');
        release();
    });

    it('badges passages until the author saves them as ready', async () => {
        const { store, release } = await setup('village');
        const node = () => defined(store.graph.nodes.find((n) => n.id === 'village-thomas-forest'));
        expect(node().isReady).toBe(false);
        expect(passageStyle(node()).badge).toBeDefined();

        store.openEditor('village-thomas-forest');
        const editor = defined(store.editor);
        editor.edit((d) => (d.isReady = true));
        expect(editor.patch).toEqual({ isReady: true });
        expect(await editor.save()).toBe(true);
        await settle();
        expect(node().isReady).toBe(true);
        expect(passageStyle(node()).badge).toBeUndefined();
        release();
    });

    it('draws the open passage’s unsaved links, and drops them again on reset', async () => {
        const { store, release } = await setup('village');
        store.openEditor('village-thomas-intro');
        const editor = defined(store.editor);
        const edgeIds = () => store.graph.edges.map((e) => e.id);
        expect(edgeIds()).not.toContain('village-thomas-intro->village-thomas-cool');

        editor.edit((d) => {
            if (d.type === 'screen' && Array.isArray(d.body) && Array.isArray(d.body[0].links))
                d.body[0].links.push({ text: 'x', passageId: 'village-th' });
        });
        // a half-typed target is not an arrow yet
        expect(store.graph.ghosts.map((g) => g.passageId)).not.toContain('village-th');
        editor.edit((d) => {
            if (d.type === 'screen' && Array.isArray(d.body) && Array.isArray(d.body[0].links))
                d.body[0].links[1].passageId = 'village-thomas-cool';
        });
        expect(edgeIds()).toContain('village-thomas-intro->village-thomas-cool');
        expect(edgeIds()).toContain('village-thomas-intro->village-thomas-forest');

        editor.discard();
        expect(edgeIds()).not.toContain('village-thomas-intro->village-thomas-cool');
        release();
    });
});

describe('parentsOf', () => {
    it('lists each passage leading here once, with its title and the edge kind, but not the passage itself', async () => {
        const { store, release } = await setup('kingdom');
        expect(store.parentsOf('kingdom-annie-intro')).toEqual([
            { id: 'kingdom-annie-palace', label: 'Palace', kind: 'link' },
        ]);
        expect(store.parentsOf('kingdom-thomas-visit')).toEqual([]);
        release();
    });

    it('includes the open passage’s unsaved links', async () => {
        const { store, release } = await setup('village');
        store.openEditor('village-thomas-intro');
        const editor = defined(store.editor);
        expect(store.parentsOf('village-thomas-cool')).toEqual([]);
        editor.edit((d) => {
            if (d.type === 'screen' && Array.isArray(d.body) && Array.isArray(d.body[0].links))
                d.body[0].links.push({ text: 'x', passageId: 'village-thomas-cool' });
        });
        expect(store.parentsOf('village-thomas-cool')).toEqual([
            { id: 'village-thomas-intro', label: 'Intro', kind: 'link' },
        ]);
        release();
    });
});

describe('finish targets', () => {
    it('lists the passages of the same character in the other chapters', async () => {
        const { store, release } = await setup('village');
        store.openEditor('village-thomas-cool');
        await settle();
        expect(store.finishOptions).toEqual([{ id: 'kingdom-thomas-visit', label: 'Kingdom Chapter' }]);
        release();
    });
});
