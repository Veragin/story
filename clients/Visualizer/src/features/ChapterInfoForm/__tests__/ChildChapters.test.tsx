// @vitest-environment jsdom
import '@story/shared'; // installs the global `_`
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
    TChapterChildDto,
    TDiagnosticDto,
    TMaybeCode,
} from '@story/protocol';
import { STRUCTURE } from '../../../dev/sampleStructure';
import { staticStructureContext } from '../../../domain/structure/structureContext';
import {
    noDiagnosticsOf,
    type TDiagnosticsOf,
} from '../../../components/inputs/inputTypes';
import {
    $,
    $$,
    click,
    flush,
    get,
    mount,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { Controlled, InStructure } from '../../../test-utils/harness';
import { ChildChapters } from '../ChildChapters/ChildChapters';
import type { TNewChapter } from '../ChildChapters/childChapterTypes';

type TChildren = TMaybeCode<TChapterChildDto[]>;

const STRUCTURE_WITH_CHAPTERS = staticStructureContext(STRUCTURE, {
    TChapter: [
        { id: 'village', label: 'Village' },
        { id: 'kingdom', label: 'Kingdom' },
        { id: 'wedding', label: 'Wedding' },
    ],
});

const ADD = 'input[data-field="children.add"]';
const shownOptions = () =>
    $$('[data-option]').map((li) => li.getAttribute('data-option'));
const diagnostic = (message: string): TDiagnosticDto => ({
    file: 'f.ts',
    line: 1,
    column: 1,
    message,
});

type TRenderOptions = {
    diagnosticsOf?: TDiagnosticsOf;
    onOpenChapter?: (chapterId: string) => void;
    onCreateChapter?: (chapter: TNewChapter) => Promise<void>;
};

const render = (initial: TChildren, options: TRenderOptions = {}) => {
    const onChange = vi.fn<(value: TChildren) => void>();
    mount(
        <InStructure structure={STRUCTURE_WITH_CHAPTERS}>
            <Controlled initial={initial} onChange={onChange}>
                {(value, change) => (
                    <ChildChapters
                        chapterId="village"
                        value={value}
                        onChange={change}
                        diagnostics={[]}
                        diagnosticsOf={options.diagnosticsOf ?? noDiagnosticsOf}
                        onOpenChapter={options.onOpenChapter}
                        onCreateChapter={options.onCreateChapter}
                    />
                )}
            </Controlled>
        </InStructure>
    );
    return onChange;
};

describe('ChildChapters', () => {
    afterEach(unmount);

    it('shows each child as a title and a condition summary', () => {
        const onOpenChapter = vi.fn();
        render(
            [
                { chapterId: 'kingdom', condition: 'after the key' },
                { chapterId: 'wedding', condition: '' },
            ],
            { onOpenChapter }
        );
        expect(get('[data-child="kingdom"]').textContent).toContain('Kingdom');
        expect(get('[data-child="kingdom"]').textContent).toContain(
            'after the key'
        );
        expect(get('[data-child="wedding"]').textContent).toContain(
            '(no condition)'
        );
        click('[data-child="wedding"] [data-action="open-child"]');
        expect(onOpenChapter).toHaveBeenCalledWith('wedding');
    });

    it('shows a missing chapter by its id, not as a link', () => {
        render([{ chapterId: 'gone', condition: '' }], {
            onOpenChapter: vi.fn(),
        });
        expect(
            get('[data-child="gone"] [data-missing="true"]').textContent
        ).toBe('gone');
        expect($('[data-child="gone"] [data-action="open-child"]')).toBeNull();
    });

    it('shows the titles without links when it cannot open chapters', () => {
        render([{ chapterId: 'kingdom', condition: '' }]);
        expect(get('[data-child="kingdom"]').textContent).toContain('Kingdom');
        expect($('[data-action="open-child"]')).toBeNull();
    });

    it('edits the condition in the expanded row', () => {
        const onChange = render([{ chapterId: 'kingdom', condition: '' }]);
        expect($('[data-field="children.0.condition"]')).toBeNull();
        click('[data-child="kingdom"] [data-action="toggle-child"]');
        typeInto(
            get<HTMLTextAreaElement>(
                'textarea[data-field="children.0.condition"]'
            ),
            'with the key'
        );
        expect(onChange).toHaveBeenLastCalledWith([
            { chapterId: 'kingdom', condition: 'with the key' },
        ]);
    });

    it('keeps the expanded rows on their child after a removal', () => {
        const onChange = render([
            { chapterId: 'kingdom', condition: '' },
            { chapterId: 'wedding', condition: '' },
        ]);
        click('[data-child="wedding"] [data-action="toggle-child"]');
        click('[data-child="kingdom"] [data-action="remove-child"]');
        expect(onChange).toHaveBeenLastCalledWith([
            { chapterId: 'wedding', condition: '' },
        ]);
        expect(get('[data-child="wedding"]').dataset.expanded).toBe('true');
    });

    it('keeps a row with diagnostics open', () => {
        render([{ chapterId: 'kingdom', condition: '' }], {
            diagnosticsOf: (path) =>
                path === '0.condition' ? [diagnostic('Bad condition')] : [],
        });
        expect(get('[data-child="kingdom"]').dataset.expanded).toBe('true');
        expect(
            get<HTMLButtonElement>(
                '[data-child="kingdom"] [data-action="toggle-child"]'
            ).disabled
        ).toBe(true);
        expect(get('[data-child="kingdom"]').textContent).toContain(
            'Bad condition'
        );
    });

    it('links an existing chapter, never itself or one already linked, and opens its row', () => {
        const onChange = render([{ chapterId: 'kingdom', condition: '' }]);
        typeInto(get<HTMLInputElement>(ADD), 'g');
        expect(shownOptions()).toEqual(['wedding']);
        click('[data-option="wedding"]');
        expect(onChange).toHaveBeenLastCalledWith([
            { chapterId: 'kingdom', condition: '' },
            { chapterId: 'wedding', condition: '' },
        ]);
        expect(get('[data-child="wedding"]').dataset.expanded).toBe('true');
        expect(get<HTMLInputElement>(ADD).value).toBe('');
    });

    it('offers to create a chapter only when it can', async () => {
        render([]);
        typeInto(get<HTMLInputElement>(ADD), 'Castle gate');
        expect($('[data-create]')).toBeNull();
        unmount();

        const onCreateChapter = vi.fn(() => Promise.resolve());
        render([], { onCreateChapter });
        typeInto(get<HTMLInputElement>(ADD), 'Wedding');
        expect($('[data-create]')).toBeNull();
        typeInto(get<HTMLInputElement>(ADD), 'Castle gate');
        expect(get('[data-create]').textContent).toBe('+ castleGate');
        click('[data-create]');
        await flush();
        expect(onCreateChapter).toHaveBeenCalledWith({
            chapterId: 'castleGate',
            title: 'Castle gate',
        });
    });

    it('shows why creating a chapter failed', async () => {
        render([], {
            onCreateChapter: () => Promise.reject(new Error('exists')),
        });
        typeInto(get<HTMLInputElement>(ADD), 'Castle gate');
        click('[data-create]');
        await flush();
        expect(get('[data-action="add-child"]').textContent).toContain(
            'exists'
        );
    });

    it('shows code it cannot edit, and converts a plain list', () => {
        const onChange = render({
            code: "[{ chapterId: 'kingdom', condition: '' }]",
        });
        expect($(ADD)).toBeNull();
        click('[data-action="convert-to-value"]');
        expect(onChange).toHaveBeenLastCalledWith([
            { chapterId: 'kingdom', condition: '' },
        ]);
        expect(get('[data-child="kingdom"]')).toBeTruthy();
    });
});
