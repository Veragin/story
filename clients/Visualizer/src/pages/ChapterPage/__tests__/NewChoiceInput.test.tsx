// @vitest-environment jsdom
import '@story/shared'; // installs the global `_`
import { act } from 'react';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { TLinkDto } from '@story/protocol';
import {
    $,
    click,
    fire,
    flush,
    get,
    mount,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { NewChoiceInput } from '../PassageEditor/NewChoiceInput';
import type { TPassageCreator } from '../PassageEditor/types';

const PREFIX = 'village-thomas-';

const CHARACTER_PASSAGES = [
    { id: 'village-thomas-forest', label: 'Dark forest' },
    { id: 'village-thomas-goHome', label: 'Home' },
];

type TCreate = TPassageCreator['create'];

describe('NewChoiceInput', () => {
    afterEach(unmount);

    const render = ({ created = true, withCreator = true } = {}) => {
        const create: Mock<TCreate> = vi.fn<TCreate>(() =>
            Promise.resolve(created)
        );
        const onAdd = vi.fn<(choice: TLinkDto) => void>();
        mount(
            <NewChoiceInput
                passageOptions={[{ id: 'other-passage' }]}
                passageCreator={
                    withCreator
                        ? {
                              idPrefix: PREFIX,
                              characterPassages: CHARACTER_PASSAGES,
                              create,
                          }
                        : undefined
                }
                onAdd={onAdd}
            />
        );
        return { create, onAdd };
    };

    const text = () => get<HTMLInputElement>('[data-field="new-choice"]');
    const idInput = () => get<HTMLInputElement>('[data-field="new-choice-id"]');
    const press = (el: HTMLElement, key: string) =>
        fire(
            el,
            new KeyboardEvent('keydown', {
                key,
                bubbles: true,
                cancelable: true,
            })
        );
    const preview = () =>
        $('[data-new-choice] [data-form-field="New choice"]')?.textContent ??
        '';

    it('creates the passage from the text after Enter twice and adds the choice', async () => {
        const { create, onAdd } = render();
        typeInto(text(), 'Go home');
        press(text(), 'Enter');
        expect(preview()).toContain('→ creates village-thomas-goHome2');
        expect(create).not.toHaveBeenCalled();

        press(text(), 'Enter');
        await flush();
        expect(create).toHaveBeenCalledWith('goHome2', { title: 'Go home' });
        expect(onAdd).toHaveBeenCalledWith({
            text: 'Go home',
            passageId: 'village-thomas-goHome2',
        });
        expect(text().value).toBe('');
        expect(preview()).not.toContain('creates');
    });

    it('confirms the preview with the button', async () => {
        const { create, onAdd } = render();
        typeInto(text(), 'Climb the tree');
        press(text(), 'Enter');
        click('[data-action="confirm-new-choice"]');
        await flush();
        expect(create).toHaveBeenCalledWith('climbTheTree', {
            title: 'Climb the tree',
        });
        expect(onAdd).toHaveBeenCalledWith({
            text: 'Climb the tree',
            passageId: 'village-thomas-climbTheTree',
        });
    });

    it('links a picked suggestion without creating anything', () => {
        const { create, onAdd } = render();
        typeInto(text(), 'Run to the forest');
        typeInto(text(), 'forest');
        click('[data-option="village-thomas-forest"]');
        expect(onAdd).toHaveBeenCalledWith({
            text: 'forest',
            passageId: 'village-thomas-forest',
        });
        expect(create).not.toHaveBeenCalled();
        expect(text().value).toBe('');
    });

    it('picks a highlighted suggestion with Enter', () => {
        const { create, onAdd } = render();
        typeInto(text(), 'dark');
        press(text(), 'ArrowDown');
        press(text(), 'Enter');
        expect(onAdd).toHaveBeenCalledWith({
            text: 'dark',
            passageId: 'village-thomas-forest',
        });
        expect(create).not.toHaveBeenCalled();
    });

    it('uses the title of a picked passage when nothing was typed', () => {
        const { onAdd } = render();
        act(() => text().focus());
        press(text(), 'ArrowDown');
        click('[data-option="village-thomas-goHome"]');
        expect(onAdd).toHaveBeenCalledWith({
            text: 'Home',
            passageId: 'village-thomas-goHome',
        });
    });

    it('respects an edited id', async () => {
        const { create, onAdd } = render();
        typeInto(text(), 'Go to the old mill');
        press(text(), 'Enter');
        click('[data-action="edit-new-choice-id"]');
        expect(idInput().value).toBe('goToTheOldMill');
        typeInto(idInput(), 'mill');
        press(idInput(), 'Enter');
        await flush();
        expect(create).toHaveBeenCalledWith('mill', {
            title: 'Go to the old mill',
        });
        expect(onAdd).toHaveBeenCalledWith({
            text: 'Go to the old mill',
            passageId: 'village-thomas-mill',
        });
    });

    it.each([
        ['', 'Required'],
        ['old-mill', 'must not contain "-"'],
        ['Mill', 'Start with a lower-case letter'],
        ['forest', 'This id is taken.'],
    ])('rejects the edited id %j', async (id, message) => {
        const { create, onAdd } = render();
        typeInto(text(), 'Go to the old mill');
        press(text(), 'Enter');
        click('[data-action="edit-new-choice-id"]');
        typeInto(idInput(), id);
        expect(get('[data-form-field="Id"]').textContent).toContain(message);
        press(idInput(), 'Enter');
        await flush();
        expect(
            get<HTMLButtonElement>('[data-action="confirm-new-choice"]')
                .disabled
        ).toBe(true);
        expect(create).not.toHaveBeenCalled();
        expect(onAdd).not.toHaveBeenCalled();
    });

    it('cancels the preview on Escape, on blur and when the text changes', () => {
        render();
        typeInto(text(), 'Wait');
        press(text(), 'Enter');
        expect(preview()).toContain('creates');
        press(text(), 'Escape');
        expect(preview()).not.toContain('creates');

        press(text(), 'Enter');
        expect(preview()).toContain('creates');
        act(() => text().blur());
        expect(preview()).not.toContain('creates');

        press(text(), 'Enter');
        typeInto(text(), 'Wait here');
        expect(preview()).not.toContain('creates');
    });

    it('keeps the preview while the id is edited and cancels it on Escape there', () => {
        render();
        typeInto(text(), 'Wait');
        press(text(), 'Enter');
        click('[data-action="edit-new-choice-id"]');
        act(() => idInput().focus());
        expect($('[data-field="new-choice-id"]')).not.toBeNull();
        press(idInput(), 'Escape');
        expect($('[data-field="new-choice-id"]')).toBeNull();
        expect(preview()).not.toContain('creates');
    });

    it('does nothing on Enter without text', () => {
        const { create, onAdd } = render();
        typeInto(text(), '   ');
        press(text(), 'Enter');
        expect(preview()).not.toContain('creates');
        expect(create).not.toHaveBeenCalled();
        expect(onAdd).not.toHaveBeenCalled();
    });

    it('keeps the text when the passage could not be created', async () => {
        const { create, onAdd } = render({ created: false });
        typeInto(text(), 'Wait');
        press(text(), 'Enter');
        press(text(), 'Enter');
        await flush();
        expect(create).toHaveBeenCalledOnce();
        expect(onAdd).not.toHaveBeenCalled();
        expect(text().value).toBe('Wait');
    });

    it('adds a choice without a target when it cannot create passages', () => {
        const { onAdd } = render({ withCreator: false });
        typeInto(text(), 'Wait');
        press(text(), 'Enter');
        expect(onAdd).toHaveBeenCalledWith({ text: 'Wait', passageId: '' });
    });
});
