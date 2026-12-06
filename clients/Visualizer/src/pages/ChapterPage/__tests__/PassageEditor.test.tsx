// @vitest-environment jsdom
import '@story/shared'; // installs the global `_`
import { act } from 'react';
import { runInAction } from 'mobx';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
    type Mock,
} from 'vitest';
import type {
    TLinkDto,
    TLinearPassageDto,
    TPassageDto,
    TRedirectPassageDto,
    TScreenPassageDto,
    TStartPassageDto,
} from '@story/protocol';
import type { TModules } from '../../../app/modules';
import type { TMockBackend } from '../../../app/mockBackend';
import { writeDraft } from '../../../core/DraftResource/draftStorage';
import { ModulesContext } from '../../../app/useModules';
import { createMockModules } from '../../../test-utils/mockModules';
import {
    $,
    click,
    fire,
    get,
    flush,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { InStructure } from '../../../test-utils/harness';
import { PassageEditor } from '../PassageEditor/PassageEditor';
import { PassageEditorStore } from '../PassageEditor/PassageEditorStore';
import { without } from '../PassageEditor/listUtils';
import type {
    TOpenPassage,
    TPassageCreator,
    TPassageParent,
} from '../PassageEditor/types';

const ITEMS = [
    { id: 'bread', label: 'Bread' },
    { id: 'axe', label: 'Axe' },
];

const PASSAGES = [
    { id: 'village-thomas-intro' },
    { id: 'village-thomas-forest' },
];

const LINK = 'body.0.links.0';

describe('PassageEditor', () => {
    let modules: TModules;
    let api: TMockBackend;
    let passages: TPassageDto[];
    let store: PassageEditorStore;
    let onOpenPassage: Mock<TOpenPassage>;

    beforeEach(async () => {
        sessionStorage.clear();
        onOpenPassage = vi.fn<TOpenPassage>();
        ({ modules, api } = createMockModules({ aiStepMs: 0 }));
        passages = (await modules.chapter.listPassages('village')).passages;
    });

    afterEach(() => {
        unmount();
        // flushes a draft write still queued, which would land in the next test
        store.resource.reset();
    });

    const open = async (
        passage: TPassageDto,
        {
            passageCreator,
            parents = [],
        }: { passageCreator?: TPassageCreator; parents?: TPassageParent[] } = {}
    ) => {
        store = new PassageEditorStore({ passage, modules });
        await mountAsync(
            <ModulesContext.Provider value={modules}>
                <InStructure>
                    <PassageEditor
                        store={store}
                        passageOptions={PASSAGES}
                        passageCreator={passageCreator}
                        onOpenPassage={onOpenPassage}
                        parents={parents}
                        finishOptions={[{ id: 'kingdom-thomas-visit' }]}
                        itemOptions={ITEMS}
                        ai={modules.ai}
                        onClose={() => undefined}
                        onDelete={() => undefined}
                        onEditSource={() => undefined}
                    />
                </InStructure>
            </ModulesContext.Provider>
        );
        await flush();
    };

    const passage = (id: string) => {
        const found = passages.find((p) => p.passageId === id);
        if (!found) throw new Error(`No passage ${id}`);
        return found;
    };

    const screen = (id: string): TScreenPassageDto => {
        const found = passage(id);
        if (found.type !== 'screen') throw new Error(`${id} is not a screen`);
        return found;
    };

    const withChoice = (passageId: TLinkDto['passageId']) => ({
        ...screen('village-thomas-intro'),
        body: [{ text: 'text', links: [{ text: 'Go', passageId }] }],
    });

    const openTargetButton = () =>
        get<HTMLButtonElement>('[data-action="open-target"]');

    const draftLink = () => {
        const { draft } = store;
        if (draft.type !== 'screen' || !Array.isArray(draft.body))
            throw new Error('Not a screen with a body');
        const links = draft.body[0]?.links;
        return Array.isArray(links) ? links[0] : undefined;
    };

    const input = (field: string) =>
        get<HTMLInputElement>(`[data-field="${field}"]`);

    const inField = (label: string, selector: string) =>
        get(`[data-form-field="${label}"] ${selector}`);

    const press = (el: HTMLElement, key: string) =>
        fire(
            el,
            new KeyboardEvent('keydown', {
                key,
                bubbles: true,
                cancelable: true,
            })
        );

    const creator = () => {
        const create = vi.fn<TPassageCreator['create']>(() =>
            Promise.resolve(true)
        );
        const passageCreator: TPassageCreator = {
            idPrefix: 'village-thomas-',
            characterPassages: [
                { id: 'village-thomas-forest', label: 'Forest' },
            ],
            create,
        };
        return { create, passageCreator };
    };

    const enterNewChoice = (text: string) => {
        const field = input('new-choice');
        typeInto(field, text);
        press(field, 'Enter');
    };

    it('edits the title as text', async () => {
        await open(screen('village-thomas-intro'));
        expect(input('title').value).toBe('Intro');
        typeInto(input('title'), 'Start');
        expect(store.draft.type === 'screen' && store.draft.title).toBe(
            'Start'
        );
        expect(store.dirty).toBe(true);
    });

    it('shows the local id as a read-only heading for a code title', async () => {
        await open({
            ...screen('village-thomas-intro'),
            title: { code: "'Hi'" },
        });
        expect($('[data-field="title"]')).toBeNull();
        expect(get('h2').textContent).toBe('intro');
    });

    it('shows the local id as the heading of a passage without a title', async () => {
        await open(passage('village-thomas-cool'));
        expect($('[data-field="title"]')).toBeNull();
        expect(get('h2').textContent).toBe('cool');
        expect(document.body.textContent).toContain('finish');
    });

    it('edits the description, saves it in the patch and discards it', async () => {
        await open({ ...screen('village-thomas-intro'), docComment: '' });
        click('[data-action="show-draft"]');
        const description = get<HTMLTextAreaElement>(
            'textarea[data-field="docComment"]'
        );
        expect(description.placeholder).toBe('Write down description here');
        typeInto(description, 'Wakes up in the village');
        expect(store.draft.docComment).toBe('Wakes up in the village');
        expect(store.patch).toEqual({ docComment: 'Wakes up in the village' });
        click('[data-action="discard"]');
        expect(store.draft.docComment).toBe('');
        expect(store.dirty).toBe(false);
    });

    it('shows the split flag in both modes, saves it in the patch and discards it', async () => {
        await open(screen('village-thomas-intro'));
        expect($('[data-flag="split"]')).toBeNull();
        act(() => store.edit((d) => (d.split = true)));
        expect(get('[data-flag="split"]').textContent).toBe('Split');
        expect(store.patch).toEqual({ split: true });
        click('[data-action="show-draft"]');
        expect($('[data-flag="split"]')).not.toBeNull();
        click('[data-action="discard"]');
        expect(store.draft.split).toBe(false);
        expect(store.dirty).toBe(false);
        expect($('[data-flag="split"]')).toBeNull();
    });

    const descriptionInput = () =>
        $<HTMLTextAreaElement>('textarea[data-field="docComment"]');

    const inOrder = (...selectors: string[]) =>
        selectors.every((selector, i) => {
            const next = selectors[i + 1];
            return (
                next === undefined ||
                (get(selector).compareDocumentPosition(get(next)) &
                    Node.DOCUMENT_POSITION_FOLLOWING) !==
                    0
            );
        });

    const EXECUTE = '[data-form-field="Execute"]';
    const IMAGE = '[aria-label="About saving the image"]';

    it('orders the full mode fields body, execute, next passage, image', async () => {
        await open(screen('village-thomas-intro'));
        expect(store.mode).toBe('full');
        expect(inOrder('[data-form-section="Body"]', EXECUTE, IMAGE)).toBe(
            true
        );
        unmount();
        await open({
            ...screen('village-thomas-intro'),
            type: 'linear',
            body: 'Walking',
        });
        expect(
            inOrder(
                '[data-field="body"]',
                EXECUTE,
                '[data-form-field="Next passage"]',
                IMAGE
            )
        ).toBe(true);
    });

    it('hides the description in full mode and hints at the notes', async () => {
        await open(screen('village-thomas-intro'));
        expect(descriptionInput()).toBeNull();
        expect(get('[data-notes-hint]').textContent).toBe(
            'Has notes: switch to Draft to see them'
        );
        unmount();
        await open({ ...screen('village-thomas-intro'), docComment: '' });
        expect($('[data-notes-hint]')).toBeNull();
    });

    it('switches between draft and full mode with the toggle', async () => {
        await open(screen('village-thomas-intro'));
        click('[data-action="show-draft"]');
        expect(store.mode).toBe('draft');
        expect(descriptionInput()?.value).toBe(
            'Thomas wakes up on the forest path and decides where to go.'
        );
        expect($('[data-form-section="Body"]')).toBeNull();
        expect($('[data-notes-hint]')).toBeNull();
        expect($('[data-passage-parents]')).not.toBeNull();
        click('[data-action="show-full"]');
        await flush();
        expect(store.mode).toBe('full');
        expect(descriptionInput()).toBeNull();
        expect($('[data-form-section="Body"]')).not.toBeNull();
    });

    it('opens a passage without written content in draft mode', async () => {
        await open({
            ...screen('village-thomas-intro'),
            body: [
                { links: [{ text: 'Go', passageId: 'village-thomas-forest' }] },
            ],
        });
        expect(store.mode).toBe('draft');
        expect(descriptionInput()).not.toBeNull();
        unmount();
        await open({
            ...screen('village-thomas-intro'),
            type: 'linear',
            body: '',
        });
        expect(store.mode).toBe('draft');
        unmount();
        await open(passage('village-thomas-cool'));
        expect(store.mode).toBe('full');
    });

    it('restores the mode picked by hand when the passage is opened again', async () => {
        await open(screen('village-thomas-intro'));
        click('[data-action="show-draft"]');
        unmount();
        await open(screen('village-thomas-intro'));
        expect(store.mode).toBe('draft');
        expect(descriptionInput()).not.toBeNull();
        unmount();
        await open(screen('village-thomas-forest'));
        expect(store.mode).toBe('full');
    });

    it('lists the passages that lead here and opens one on click', async () => {
        await open(screen('village-thomas-forest'), {
            parents: [
                { id: 'village-thomas-intro', label: 'Intro', kind: 'link' },
            ],
        });
        const chip = get('[data-parent="village-thomas-intro"]');
        expect(chip.textContent).toBe('Intro');
        expect(chip.dataset.kind).toBe('link');
        click('[data-parent="village-thomas-intro"]');
        expect(onOpenPassage).toHaveBeenCalledWith('village-thomas-intro');
    });

    it('says when no passage leads here, except for a start passage', async () => {
        await open(screen('village-thomas-forest'));
        expect(get('[data-passage-parents]').textContent).toContain(
            'No passage leads here'
        );
        unmount();
        const start: TStartPassageDto = {
            ...screen('village-thomas-intro'),
            type: 'start',
            description: '',
        };
        await open(start);
        expect($('[data-passage-parents]')).toBeNull();
    });

    it('copies the passage id on click', async () => {
        const writeText = vi.fn(() => Promise.resolve());
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        const intro = screen('village-thomas-intro');
        await open(intro);
        click(`[data-copy="${intro.passageId}"]`);
        await flush();
        expect(writeText).toHaveBeenCalledWith(intro.passageId);
        expect(get(`[data-copy="${intro.passageId}"]`).dataset.copyState).toBe(
            'copied'
        );
    });

    it('edits a choice: text, priority and the cost items', async () => {
        await open(screen('village-thomas-intro'));
        click('[data-action="toggle-choice"]');
        expect(input(`${LINK}.text`).value).toBe('Lets go to the forest');
        expect(input(`${LINK}.autoPriortiy`).value).toBe('1');
        expect(get<HTMLInputElement>('[aria-label="Time (min)"]').value).toBe(
            '10'
        );

        typeInto(input(`${LINK}.autoPriortiy`), '3');
        expect(draftLink()?.autoPriortiy).toBe(3);

        click('[data-form-field="Items"] [data-action="add-field"]');
        click(`[data-field="${LINK}.cost.items"] [data-action="add-item"]`);
        expect(draftLink()?.cost).toEqual({
            time: { seconds: 600 },
            items: [{ id: 'bread', amount: 1 }],
        });

        typeInto(get<HTMLInputElement>('[aria-label="Item 1 amount"]'), '4');
        click('[data-form-field="Tools"] [data-action="add-field"]');
        click(`[data-field="${LINK}.cost.tools"] [data-action="add-item"]`);
        expect(draftLink()?.cost).toEqual({
            time: { seconds: 600 },
            items: [{ id: 'bread', amount: 4 }],
            tools: ['bread'],
        });
    });

    it('creates a target passage from the typed id', async () => {
        const { create, passageCreator } = creator();
        await open(screen('village-thomas-intro'), { passageCreator });
        click('[data-action="toggle-choice"]');

        typeInto(input(`${LINK}.passageId`), 'Old Lake');
        const firstRow = get('[role="listbox"] li');
        expect(firstRow.dataset.create).toBe('village-thomas-oldLake');
        expect(firstRow.textContent).toBe('+ village-thomas-oldLake');

        click('[data-create]');
        await flush();
        expect(create).toHaveBeenCalledWith('oldLake', {});
        expect(draftLink()?.passageId).toBe('village-thomas-oldLake');
    });

    it('offers to create the target passage from the choice text', async () => {
        const { create, passageCreator } = creator();
        await open(screen('village-thomas-intro'), { passageCreator });
        click('[data-action="toggle-choice"]');

        press(input(`${LINK}.passageId`), 'ArrowDown');
        const firstRow = get('[role="listbox"] li');
        expect(firstRow.dataset.create).toBe(
            'village-thomas-letsGoToTheForest'
        );
        expect(firstRow.textContent).toBe(
            '+ village-thomas-letsGoToTheForest from the choice text'
        );

        click('[data-create]');
        await flush();
        expect(create).toHaveBeenCalledWith('letsGoToTheForest', {
            title: 'Lets go to the forest',
        });
        expect(draftLink()?.passageId).toBe('village-thomas-letsGoToTheForest');
    });

    it('adds a choice in full mode with the new choice input', async () => {
        const { create, passageCreator } = creator();
        await open(screen('village-thomas-intro'), { passageCreator });
        expect(store.mode).toBe('full');
        expect($('[data-action="add-choice"]')).toBeNull();

        enterNewChoice('Old Lake');
        expect(inField('New choice', '').textContent).toContain(
            '→ creates village-thomas-oldLake'
        );
        press(input('new-choice'), 'Enter');
        await flush();
        expect(create).toHaveBeenCalledWith('oldLake', { title: 'Old Lake' });
        const links = screenBody()[0]?.links;
        expect(Array.isArray(links) && links[links.length - 1]).toEqual({
            text: 'Old Lake',
            passageId: 'village-thomas-oldLake',
        });
        expect($('[data-expanded]')).toBeNull();
    });

    it('hides a literal target in the collapsed choice and opens it', async () => {
        await open(withChoice('village-thomas-forest'));
        expect($('[data-expanded]')).toBeNull();
        expect(document.body.textContent).not.toContain(
            'village-thomas-forest'
        );
        expect(openTargetButton().disabled).toBe(false);
        click('[data-action="open-target"]');
        expect(onOpenPassage).toHaveBeenCalledWith('village-thomas-forest');
    });

    it('disables the open button for a missing or a code target', async () => {
        await open(withChoice('village-thomas-missing'));
        expect(openTargetButton().disabled).toBe(true);
        unmount();
        await open(withChoice({ code: 'next' }));
        expect(openTargetButton().disabled).toBe(true);
        expect(onOpenPassage).not.toHaveBeenCalled();
    });

    it('switches a time-only cost to minutes', async () => {
        await open(screen('village-thomas-intro'));
        click('[data-action="toggle-choice"]');
        click('[data-form-field="Time (min)"] [data-action="remove-field"]');
        expect(draftLink()?.cost).toEqual({});
        click('[data-form-field="Cost"] [data-action="remove-field"]');
        expect(draftLink()?.cost).toBeUndefined();
        click('[data-form-field="Cost"] [data-action="add-field"]');
        expect(draftLink()?.cost).toEqual({ seconds: 600 });
        typeInto(get<HTMLInputElement>('[aria-label="Cost minutes"]'), '2');
        expect(draftLink()?.cost).toEqual({ seconds: 120 });
    });

    it('shows a code cost read-only and resets it', async () => {
        await open(screen('village-thomas-forest'));
        click('[data-action="toggle-choice"]');
        expect(inField('Cost', '[data-code-value]').textContent).toContain(
            'DeltaTime.fromMin(1)'
        );
        expect(
            $('[data-form-field="Cost"] [data-action="convert-to-value"]')
        ).toBeNull();
        click('[data-form-field="Cost"] [data-action="reset-value"]');
        expect(draftLink()?.cost).toEqual({ seconds: 600 });
    });

    it('converts a code cost that is a plain cost object', async () => {
        const intro = screen('village-thomas-intro');
        await open({
            ...intro,
            body: [
                {
                    text: 'text',
                    links: [
                        {
                            text: 'Go',
                            passageId: 'village-thomas-forest',
                            cost: {
                                code: "{ time: DeltaTime.fromMin(5), tools: ['axe'] }",
                            },
                        },
                    ],
                },
            ],
        });
        click('[data-action="toggle-choice"]');
        click('[data-form-field="Cost"] [data-action="convert-to-value"]');
        expect(draftLink()?.cost).toEqual({
            time: { seconds: 300 },
            tools: ['axe'],
        });
    });

    it('shows diagnostics at their field and opens the choice', async () => {
        await open(screen('village-thomas-intro'));
        act(() =>
            runInAction(() => {
                store.resource.diagnostics = [
                    {
                        file: 'intro.ts',
                        line: 1,
                        column: 1,
                        message: 'Unknown item',
                        field: `${LINK}.cost.items.0.id`,
                    },
                ];
            })
        );
        expect(inField('Items', '').textContent).toContain('Unknown item');
        expect(inField('Tools', '').textContent).not.toContain('Unknown item');
    });

    it('adds the next passage of a linear passage but does not remove it', async () => {
        const linear: TLinearPassageDto = {
            ...screen('village-thomas-intro'),
            type: 'linear',
            body: 'Walking',
        };
        await open(linear);
        expect(input('title').value).toBe(linear.title);
        expect(input('body').value).toBe('Walking');
        typeInto(input('title'), 'Walk');
        expect(store.patch).toEqual({ title: 'Walk' });
        click('[data-form-field="Next passage"] [data-action="add-field"]');
        expect(store.draft.type === 'linear' && store.draft.nextPassageId).toBe(
            'village-thomas-intro'
        );
        expect(
            $('[data-form-field="Next passage"] [data-action="remove-field"]')
        ).toBeNull();
    });

    it('edits the description of a start passage', async () => {
        const start: TStartPassageDto = {
            ...screen('village-thomas-intro'),
            type: 'start',
            description: 'Waking up',
        };
        await open(start);
        typeInto(input('description'), 'Morning');
        expect(store.draft.type === 'start' && store.draft.description).toBe(
            'Morning'
        );
    });

    it('edits the target of a redirect and adds another one', async () => {
        const redirect: TRedirectPassageDto = {
            ...screen('village-thomas-intro'),
            type: 'redirect',
            body: [{ redirect: 'village-thomas-forest' }],
        };
        await open(redirect);
        expect(input('body.0.redirect').value).toBe('village-thomas-forest');
        click('[data-action="add-redirect"]');
        expect(store.draft.type === 'redirect' && store.draft.body).toEqual([
            { redirect: 'village-thomas-forest' },
            { condition: { code: 'true' }, redirect: '' },
        ]);
    });

    it('offers the passages of other chapters as a finish target', async () => {
        await open(passage('village-thomas-cool'));
        const target = input('nextPassageId');
        expect(target.value).toBe('village-thomas-');
        expect(
            inField('Next passage (another chapter)', '').textContent
        ).toContain('Not one of the options');
    });
    const draftScreen = (
        body: TScreenPassageDto['body'] = [
            { links: [{ text: 'Go', passageId: 'village-thomas-forest' }] },
        ]
    ): TScreenPassageDto => ({
        ...screen('village-thomas-intro'),
        docComment: 'Thomas picks a path',
        body,
    });

    const screenBody = () => {
        const { draft } = store;
        if (draft.type !== 'screen' || !Array.isArray(draft.body))
            throw new Error('Not a screen with a body');
        return draft.body;
    };

    const implementButton = () =>
        get<HTMLButtonElement>('[data-action="implement-with-ai"]');

    it('shows the description, the parents, the choices and the AI row in draft mode', async () => {
        await modules.ai.load();
        await open(draftScreen(), {
            parents: [
                { id: 'village-thomas-start', label: 'Start', kind: 'next' },
            ],
        });
        expect(store.mode).toBe('draft');
        expect(descriptionInput()?.value).toBe('Thomas picks a path');
        expect($('[data-parent="village-thomas-start"]')).not.toBeNull();
        expect(input('body.0.links.0.text').value).toBe('Go');
        expect(input('body.0.links.0.passageId').value).toBe(
            'village-thomas-forest'
        );
        click(
            '[data-draft-choice="body.0.links.0"] [data-action="open-target"]'
        );
        expect(onOpenPassage).toHaveBeenCalledWith('village-thomas-forest');
        expect(
            inOrder(
                'textarea[data-field="docComment"]',
                '[data-form-section="Choices"]',
                '[data-draft-ai-row]'
            )
        ).toBe(true);
        click('[data-field="split"] input');
        expect(store.patch).toEqual({ split: true });
        expect(implementButton().disabled).toBe(false);
    });

    it('hides the AI row when the AI is not available', async () => {
        await open(draftScreen());
        expect($('[data-form-section="Choices"]')).not.toBeNull();
        expect($('[data-draft-ai-row]')).toBeNull();
    });

    it('adds, edits and removes a choice in draft mode', async () => {
        await open(draftScreen());
        enterNewChoice('Stay');
        expect(screenBody()).toEqual([
            {
                links: [
                    { text: 'Go', passageId: 'village-thomas-forest' },
                    { text: 'Stay', passageId: '' },
                ],
            },
        ]);
        typeInto(input('body.0.links.1.text'), 'Stay here');
        click(
            '[data-draft-choice="body.0.links.0"] [data-action="remove-choice"]'
        );
        expect(screenBody()).toEqual([
            { links: [{ text: 'Stay here', passageId: '' }] },
        ]);
    });

    it('creates the target of a new draft choice from its text', async () => {
        const { create, passageCreator } = creator();
        await open(draftScreen(), { passageCreator });
        enterNewChoice('Old Lake');
        expect(create).not.toHaveBeenCalled();
        click('[data-action="edit-new-choice-id"]');
        typeInto(input('new-choice-id'), 'lake');
        press(input('new-choice-id'), 'Enter');
        await flush();
        expect(create).toHaveBeenCalledWith('lake', { title: 'Old Lake' });
        expect(screenBody()[0]?.links).toEqual([
            { text: 'Go', passageId: 'village-thomas-forest' },
            { text: 'Old Lake', passageId: 'village-thomas-lake' },
        ]);
    });

    it('links a picked passage to a new draft choice without creating it', async () => {
        const { create, passageCreator } = creator();
        await open(draftScreen([]), { passageCreator });
        typeInto(input('new-choice'), 'Run');
        typeInto(input('new-choice'), 'fore');
        click('[data-option="village-thomas-forest"]');
        expect(create).not.toHaveBeenCalled();
        expect(screenBody()).toEqual([
            { links: [{ text: 'fore', passageId: 'village-thomas-forest' }] },
        ]);
    });

    it('marks a conditional choice and sends code choices to full mode', async () => {
        await open(
            draftScreen([
                {
                    condition: { code: 's.hasKey' },
                    links: [
                        { text: 'Unlock', passageId: 'village-thomas-forest' },
                    ],
                },
                { links: { code: 'moreLinks()' } },
            ])
        );
        expect(get('[data-chip="conditional"]').textContent).toBe(
            'conditional'
        );
        expect(get('[data-full-mode-hint]').textContent).toContain(
            'Some choices are code.'
        );
        enterNewChoice('Leave');
        expect(screenBody()).toHaveLength(3);
        click('[data-action="edit-in-full"]');
        expect(store.mode).toBe('full');
    });

    it('lists the next passage, the redirects and the finish target in draft mode', async () => {
        await open({
            ...screen('village-thomas-intro'),
            type: 'linear',
            body: '',
            nextPassageId: 'village-thomas-forest',
        });
        expect(store.mode).toBe('draft');
        expect(input('nextPassageId').value).toBe('village-thomas-forest');
        click('[data-form-field="Next passage"] [data-action="open-target"]');
        expect(onOpenPassage).toHaveBeenCalledWith('village-thomas-forest');
        unmount();

        const redirect: TRedirectPassageDto = {
            ...screen('village-thomas-intro'),
            type: 'redirect',
            body: [
                {
                    condition: { code: 's.day > 1' },
                    redirect: 'village-thomas-forest',
                },
            ],
        };
        await open(redirect);
        click('[data-action="show-draft"]');
        expect(input('body.0.redirect').value).toBe('village-thomas-forest');
        expect($('[data-chip="conditional"]')).not.toBeNull();
        expect($('[data-form-field="Condition"]')).toBeNull();
        click('[data-action="remove-redirect"]');
        expect(store.draft.type === 'redirect' && store.draft.body).toEqual([]);
        unmount();

        await open(passage('village-thomas-cool'));
        click('[data-action="show-draft"]');
        expect(input('nextPassageId').value).toBe('village-thomas-');
    });

    it('disables the AI button without a description or while the AI is locked', async () => {
        await modules.ai.load();
        await open({ ...draftScreen(), docComment: '' });
        expect(implementButton().disabled).toBe(true);
        typeInto(descriptionInput() ?? input('docComment'), 'A path');
        expect(implementButton().disabled).toBe(false);
        act(() => modules.ai.setCredits(0));
        expect(implementButton().disabled).toBe(true);
    });

    it('saves, opens the AI sidebar and sends the implement command', async () => {
        await modules.ai.load();
        const update = vi.spyOn(modules.chapter, 'updatePassage');
        const send = vi.spyOn(api.apis.ai, 'sendAiMessage');
        await open(draftScreen());
        typeInto(descriptionInput() ?? input('docComment'), 'A new note');
        click('[data-action="implement-with-ai"]');
        await vi.waitFor(() => expect(send).toHaveBeenCalled());
        expect(send).toHaveBeenCalledWith(
            {},
            { text: '/implement-from-description village-thomas-intro' }
        );
        expect(update).toHaveBeenCalledWith(
            'village-thomas-intro',
            expect.objectContaining({ docComment: 'A new note' })
        );
        expect(update.mock.invocationCallOrder[0]).toBeLessThan(
            send.mock.invocationCallOrder[0] ?? 0
        );
        expect(store.dirty).toBe(false);
        expect(modules.ai.open).toBe(true);
    });

    it('sends nothing when the save fails', async () => {
        await modules.ai.load();
        const update = vi
            .spyOn(modules.chapter, 'updatePassage')
            .mockRejectedValue(new Error('Disk full'));
        const send = vi.spyOn(api.apis.ai, 'sendAiMessage');
        await open(draftScreen());
        typeInto(descriptionInput() ?? input('docComment'), 'A new note');
        click('[data-action="implement-with-ai"]');
        await vi.waitFor(() => expect(update).toHaveBeenCalled());
        await flush();
        expect(store.resource.saveError).toContain('Disk full');
        expect(send).not.toHaveBeenCalled();
        expect(modules.ai.open).toBe(false);
    });

    it('fills the fields a stored draft predates from the passage', () => {
        const intro: TScreenPassageDto = {
            ...screen('village-thomas-intro'),
            execute: { code: '() => {}' },
        };
        const old = without(intro, 'split');
        writeDraft(`passage:${intro.passageId}`, {
            baseVersion: intro.version,
            base: old,
            draft: { ...without(old, 'execute'), docComment: 'Old note' },
        });
        store = new PassageEditorStore({ passage: intro, modules });
        expect(store.draft.split).toBe(false);
        expect(store.patch).toEqual({ docComment: 'Old note', execute: null });
    });

    const threeChoices = (): TScreenPassageDto => ({
        ...screen('village-thomas-intro'),
        body: [
            {
                text: 'A fork',
                links: [
                    { text: 'Forest', passageId: 'village-thomas-forest' },
                    { text: 'Back', passageId: 'village-thomas-intro' },
                    { text: 'Cave', passageId: 'village-thomas-cave' },
                ],
            },
        ],
    });

    const pickType = (type: string) => {
        click('[aria-haspopup="menu"]');
        click(`[data-passage-type="${type}"]`);
    };

    it('changes the type from the heading badge and warns about dropped choices', async () => {
        const intro = threeChoices();
        await open(intro);
        click('[aria-haspopup="menu"]');
        expect(
            get('[data-passage-type="screen"]').getAttribute('aria-checked')
        ).toBe('true');
        click('[data-passage-type="linear"]');
        expect(store.draft).toMatchObject({
            type: 'linear',
            title: intro.title,
            body: '',
            nextPassageId: 'village-thomas-forest',
        });
        expect(input('body').value).toBe('');
        expect(get('[data-notice="dropped-targets"]').textContent).toContain(
            '2 choices were dropped'
        );
        expect(store.patch).toMatchObject({
            type: 'linear',
            body: '',
            nextPassageId: 'village-thomas-forest',
        });

        pickType('screen');
        expect(store.draft).toEqual(intro);
        expect(store.dirty).toBe(false);
        expect($('[data-notice="dropped-targets"]')).toBeNull();
    });

    it('lists the target of the new type in draft mode', async () => {
        await open(threeChoices());
        click('[data-action="show-draft"]');
        pickType('redirect');
        expect(input('body.0.redirect').value).toBe('village-thomas-forest');
        pickType('finish');
        expect(input('nextPassageId').value).toBe('village-thomas-intro');
        expect(get('[data-notice="dropped-targets"]').textContent).toContain(
            '3 redirects were dropped'
        );
    });

    it('saves a type change with every field of the new type and clears the stash', async () => {
        const intro = screen('village-thomas-intro');
        await open(intro);
        act(() => store.changeType('linear'));
        typeInto(input('body'), 'Thomas walks.');
        expect(store.patch).toEqual({
            type: 'linear',
            docComment: intro.docComment,
            isReady: intro.isReady,
            split: intro.split,
            execute: null,
            title: intro.title,
            image: intro.image,
            body: 'Thomas walks.',
            nextPassageId: 'village-thomas-forest',
        });
        expect(Object.keys(store.stash)).toEqual(['screen']);
        await act(() => store.save());
        expect(store.base).toMatchObject({
            type: 'linear',
            body: 'Thomas walks.',
        });
        expect(store.base).not.toHaveProperty('links');
        expect(store.dirty).toBe(false);
        expect(store.stash).toEqual({});
    });

    it('discards a type change with its stash', async () => {
        await open(threeChoices());
        pickType('start');
        expect(store.dropped?.targets).toHaveLength(2);
        click('[data-action="discard"]');
        expect(store.draft.type).toBe('screen');
        expect(store.stash).toEqual({});
        expect(store.dropped).toBeNull();
        expect($('[data-notice="dropped-targets"]')).toBeNull();
    });

    it('keeps a type-changed draft over a reload, unless the file changed meanwhile', () => {
        const intro = screen('village-thomas-intro');
        const draft: TLinearPassageDto = {
            ...intro,
            type: 'linear',
            body: 'Walking',
        };
        writeDraft<TPassageDto>(`passage:${intro.passageId}`, {
            baseVersion: intro.version,
            base: intro,
            draft: without(draft, 'split'),
        });
        store = new PassageEditorStore({ passage: intro, modules });
        expect(store.draft).toEqual({ ...draft, split: intro.split });
        expect(store.patch).toMatchObject({ type: 'linear', body: 'Walking' });

        const changed = { ...intro, version: 'changed-on-disk' };
        store = new PassageEditorStore({ passage: changed, modules });
        expect(store.draft).toEqual(changed);
    });
});
