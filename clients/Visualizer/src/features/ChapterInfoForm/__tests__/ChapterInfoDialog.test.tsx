// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../core/http/ApiError';
import { ModulesContext } from '../../../app/useModules';
import { modals } from '../../../shell/modals';
import { ModalHost } from '../../../shell/ModalHost';
import {
    $,
    $$,
    click,
    flush,
    get,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import {
    startMockModules,
    settle,
    type TStartedMockModules,
} from '../../../test-utils/mockModules';
import { ChapterInfoDialog } from '../ChapterInfoDialog';

describe('ChapterInfoDialog', () => {
    let stores: TStartedMockModules;
    let onClose: () => void;

    const open = async (chapterId: string) => {
        await mountAsync(
            <ModulesContext.Provider value={stores.modules}>
                <ChapterInfoDialog chapterId={chapterId} onClose={onClose} />
                <ModalHost />
            </ModulesContext.Provider>
        );
        await act(settle);
    };

    beforeEach(() => {
        sessionStorage.clear();
        stores = startMockModules();
        onClose = vi.fn();
    });

    const buttonLabelled = (label: string) => {
        const button = $$<HTMLButtonElement>('button').find(
            (b) => b.textContent === label
        );
        if (!button) throw new Error(`No ${label} button`);
        return button;
    };
    const saveButton = () => buttonLabelled('Save');
    const INIT = '[data-form-section="Initial data"]';

    afterEach(() => {
        act(() => modals.closeAll());
        unmount();
        stores.release();
    });

    it('renders the chapter on the new inputs, init typed by the data type', async () => {
        await open('kingdom');
        const labels = $$('[data-form-field]').map(
            (el) => el.dataset.formField
        );
        expect(labels).toEqual(
            expect.arrayContaining(['Location', 'Time range'])
        );
        expect(labels).not.toContain('Init');
        expect(
            $$('[data-form-section]').map((el) => el.dataset.formSection)
        ).toEqual(['Child chapters', 'Initial data', 'Data type']);
        expect(
            get('[data-form-section="Data type"] [data-data-type-summary]')
        ).toBeTruthy();
        expect(get('[data-data-type-summary]').textContent).toContain(
            'TKingdomChapterData · 1 field'
        );
        expect($('[data-form-section="dataType"]')).toBeNull();
        expect($('[data-field="title"]')).toBeNull();
        expect($('[data-field="description"]')).toBeNull();
        expect(
            get(`${INIT} > :first-child [data-action="show-code"]`)
        ).toBeTruthy();
        expect(get(`${INIT} [data-form-field="mojePromena"]`)).toBeTruthy();
        expect(
            get<HTMLInputElement>('[data-field="timeRange.start"]').value
        ).toBe('2.1. 8:00');
    });

    it('saves the edited fields only', async () => {
        await open('village');
        typeInto(
            get<HTMLInputElement>('[data-field="timeRange.end"]'),
            '6.1. 8:00'
        );
        act(() => saveButton().click());
        await act(settle);
        const saved = await stores.modules.chapter.getChapter('village');
        expect(saved.timeRange).toEqual({
            start: '2.1. 8:00',
            end: '6.1. 8:00',
        });
        expect(saved.description).toBe('A village chapter is happening');
        expect(onClose).toHaveBeenCalled();
    });

    it('saves the author description apart from the in-game one', async () => {
        await open('village');
        const updateChapter = vi.spyOn(stores.modules.chapter, 'updateChapter');
        typeInto(
            get<HTMLTextAreaElement>('textarea[data-field="docComment"]'),
            'Thomas wakes up'
        );
        act(() => saveButton().click());
        await act(settle);
        expect(updateChapter).toHaveBeenCalledWith(
            'village',
            expect.objectContaining({ docComment: 'Thomas wakes up' })
        );
        expect(updateChapter.mock.calls[0]?.[1]).not.toHaveProperty(
            'description'
        );
    });

    it('data type dialog opens and edits migrate init', async () => {
        await open('wedding');
        click('[data-action="edit-data-type"]');
        click(
            '[data-form-section="dataType"] [data-action="add-structure-field"]'
        );
        await flush();
        expect(get(`${INIT} [data-form-field="field"]`)).toBeTruthy();
        typeInto(get<HTMLInputElement>('[data-field="field-key"]'), 'mood');
        await flush();
        expect($(`${INIT} [data-form-field="field"]`)).toBeNull();
        expect(get('[data-data-type-summary]').textContent).toContain(
            'TWeddingChapterData · 1 field'
        );
        act(() => buttonLabelled('Done').click());
        expect($('[data-form-section="dataType"]')).toBeNull();
        act(() => saveButton().click());
        await act(settle);
        const saved = await stores.modules.chapter.getChapter('wedding');
        expect(saved.init).toEqual({ mood: '' });
        expect(saved.dataType?.fields?.map((f) => f.key)).toEqual(['mood']);
    });

    it('edits the children without chapter navigation or creation', async () => {
        await open('kingdom');
        expect(get('[data-child="village"]').textContent).toContain('Village');
        expect($('[data-action="open-child"]')).toBeNull();

        const add = get<HTMLInputElement>('input[data-field="children.add"]');
        typeInto(add, 'Castle gate');
        expect($('[data-create]')).toBeNull();
        typeInto(add, '');
        const offered = $$('[data-option]').map((li) => li.dataset.option);
        expect(offered).not.toContain('kingdom');
        expect(offered).not.toContain('village');
        click('[data-option="wedding"]');
        await flush();
        act(() => saveButton().click());
        await act(settle);
        expect(
            (await stores.modules.chapter.getChapter('kingdom')).children
        ).toEqual([
            { condition: 'asdasd', chapterId: 'village' },
            { condition: '', chapterId: 'wedding' },
        ]);
    });

    it('shows save diagnostics at the nested init field and the rest above the form', async () => {
        await open('village');
        const diagnostic = (message: string, field?: string) => ({
            file: 'f.ts',
            line: 1,
            column: 1,
            message,
            field,
        });
        vi.spyOn(stores.modules.chapter, 'updateChapter').mockRejectedValue(
            new ApiError(422, {
                error: 'invalid',
                diagnostics: [
                    diagnostic('Not a number', 'init.mojePromena.time'),
                    diagnostic('Somewhere else'),
                ],
            })
        );
        typeInto(
            get<HTMLInputElement>('[data-field="timeRange.end"]'),
            '6.1. 8:00'
        );
        act(() => saveButton().click());
        await act(settle);
        expect(get('[data-form-field="time"]').textContent).toContain(
            'Not a number'
        );
        expect(get('[data-form-field="Location"]').textContent).not.toContain(
            'Not a number'
        );
        expect(document.body.textContent).toContain('Somewhere else');
        expect(onClose).not.toHaveBeenCalled();
    });
});
