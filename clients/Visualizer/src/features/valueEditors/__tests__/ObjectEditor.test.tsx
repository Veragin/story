import '@story/shared'; // installs the global `_`
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
    TDiagnosticDto,
    TFieldDesc,
    TMaybeCode,
    TValueRecord,
} from '@story/protocol';
import { ObjectEditor } from '../ObjectEditor/ObjectEditor';
import {
    $,
    $$,
    click,
    fire,
    get,
    mount,
    selectOption,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { Controlled, InStructure } from '../../../test-utils/harness';
import type { TDiagnosticsOf } from '../../../components/inputs/inputTypes';

const FIELDS: TFieldDesc[] = [
    { key: 'health', type: { t: 'number' }, optional: false },
    {
        key: 'location',
        type: { t: 'ref', name: 'Location' },
        optional: false,
        locked: true,
    },
    { key: 'mood', type: { t: 'literal', name: 'TMood' }, optional: true },
];

const STATS: TFieldDesc = {
    key: 'stats',
    type: { t: 'struct', name: 'TStats' },
    optional: true,
};

const diagnostic = (message: string): TDiagnosticDto => ({
    file: 'f.ts',
    line: 1,
    column: 1,
    message,
});

describe('ObjectEditor', () => {
    afterEach(unmount);

    const render = (
        initial: TMaybeCode<TValueRecord>,
        fields?: TFieldDesc[],
        allowCustomFields?: boolean,
        diagnosticsOf?: TDiagnosticsOf
    ) => {
        const onChange = vi.fn();
        mount(
            <InStructure>
                <Controlled initial={initial} onChange={onChange}>
                    {(value, change) => (
                        <ObjectEditor
                            value={value}
                            onChange={change}
                            fields={fields}
                            allowCustomFields={allowCustomFields}
                            diagnosticsOf={diagnosticsOf}
                            ariaLabel="Init"
                        />
                    )}
                </Controlled>
            </InStructure>
        );
        return onChange;
    };

    const CODE = 'textarea[aria-label="Init code"]';
    const showInputs = () =>
        get<HTMLButtonElement>('[data-action="show-inputs"]');
    const rowKeys = (scope = '') =>
        $$(`${scope} [data-object-fields] > [data-form-field]`).map(
            (row) => row.dataset.formField
        );
    const toggleOf = (key: string) =>
        get<HTMLButtonElement>(
            `[data-form-field="${key}"] [data-action="toggle-field"]`
        );

    it('lays the fields out as key | input rows, one per present or required field', () => {
        render({ health: 10, location: 'forest', energy: 2 }, FIELDS);
        expect(rowKeys()).toEqual(['health', 'location', 'energy']);
        const line = get('[data-form-field="health"]').firstElementChild;
        expect(line?.children).toHaveLength(2);
        expect(line?.children[0]?.textContent).toBe('health');
        expect(
            line?.children[1]?.querySelector<HTMLInputElement>(
                'input[aria-label="health"]'
            )?.value
        ).toBe('10');
        expect($('[data-form-field="mood"]')).toBeNull();
        expect(
            $('[data-action="add-optional-field"][data-key="mood"]')
        ).toBeTruthy();
    });

    it('shows a nested value as a summary and edits it once expanded', () => {
        const onChange = render(
            { health: 1, location: 'forest', stats: { strength: 2 } },
            [...FIELDS, STATS]
        );
        const stats = '[data-form-field="stats"]';
        expect(toggleOf('stats').textContent).toBe('{ 1 field }');
        expect(toggleOf('stats').getAttribute('aria-expanded')).toBe('false');
        expect($(`${stats} input[aria-label="strength"]`)).toBeNull();

        click(`${stats} [data-action="toggle-field"]`);
        expect(toggleOf('stats').getAttribute('aria-expanded')).toBe('true');
        expect(rowKeys(stats)).toEqual(['strength']);
        typeInto(
            get<HTMLInputElement>(`${stats} input[aria-label="strength"]`),
            '5'
        );
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
            stats: { strength: 5 },
        });

        click(`${stats} [data-action="toggle-field"]`);
        expect($(`${stats} input[aria-label="strength"]`)).toBeNull();
    });

    it('summarises a nested array by its item count', () => {
        render({ tags: ['a', 'b'] });
        expect(toggleOf('tags').textContent).toBe('[ 2 items ]');
        click('[data-form-field="tags"] [data-action="toggle-field"]');
        expect($$('[data-form-field="tags"] [role="listitem"]')).toHaveLength(
            2
        );
    });

    it('keeps a nested value with diagnostics open, with the diagnostic at its field', () => {
        render(
            { health: 1, location: 'forest', stats: { strength: 2 } },
            [...FIELDS, STATS],
            undefined,
            (path) =>
                path === 'stats.strength' ? [diagnostic('Too strong')] : []
        );
        const strength =
            '[data-form-field="stats"] [data-form-field="strength"]';
        expect(toggleOf('stats').getAttribute('aria-expanded')).toBe('true');
        expect(toggleOf('stats').disabled).toBe(true);
        expect(get(`${strength} [data-diagnostics]`).textContent).toContain(
            'Too strong'
        );
        expect($('[data-form-field="health"] [data-diagnostics]')).toBeNull();
    });

    it('shows the diagnostics of a field on a line under its row', () => {
        render({ health: 1, location: 'forest' }, FIELDS, undefined, (path) =>
            path === 'health' ? [diagnostic('Not a number')] : []
        );
        const row = get('[data-form-field="health"]');
        const diagnostics = get(
            '[data-form-field="health"] [data-diagnostics]'
        );
        expect(diagnostics.textContent).toContain('Not a number');
        expect(diagnostics.parentElement?.parentElement).toBe(row);
        expect(row.firstElementChild?.contains(diagnostics)).toBe(false);
        expect(
            get('[data-form-field="health"] input').getAttribute('aria-invalid')
        ).toBe('true');
    });

    it('round-trips inputs → code → inputs without losing the values', () => {
        const initial = { health: 10, location: 'forest' };
        const onChange = render(initial, FIELDS);
        expect(get<HTMLInputElement>('input[aria-label="health"]').value).toBe(
            '10'
        );

        click('[data-action="show-code"]');
        expect(onChange).toHaveBeenLastCalledWith({
            code: "{ health: 10, location: 'forest' }",
        });
        expect(get<HTMLTextAreaElement>(CODE).value).toBe(
            "{ health: 10, location: 'forest' }"
        );

        click('[data-action="show-inputs"]');
        expect(onChange).toHaveBeenLastCalledWith(initial);
    });

    it('parses edited code back into inputs', () => {
        const onChange = render({ code: '{ health: 1 }' }, FIELDS);
        typeInto(
            get<HTMLTextAreaElement>(CODE),
            "{ health: 3, location: 'village' }"
        );
        click('[data-action="show-inputs"]');
        expect(onChange).toHaveBeenLastCalledWith({
            health: 3,
            location: 'village',
        });
    });

    it('blocks the inputs view for code that does not parse', () => {
        render({ code: '{ health: 1' }, FIELDS);
        expect(showInputs().disabled).toBe(true);
        expect(document.body.textContent).toContain('Missing }');
    });

    it('validates code against the fields', () => {
        render({ code: "{ health: 'x', mood: 'sad', energy: 1 }" }, FIELDS);
        const text = document.body.textContent ?? '';
        expect(text).toContain('location: Missing required field');
        expect(text).toContain('energy: Unknown field');
        expect(text).toContain('health: Expected a number');
        expect(text).toContain("mood: 'sad' is not in TMood");
        expect(showInputs().disabled).toBe(false);
    });

    it('adds a missing optional field from its chip and removes it again', () => {
        const onChange = render({ health: 1, location: 'forest' }, FIELDS);
        expect($('[data-form-field="mood"]')).toBeNull();
        click('[data-action="add-optional-field"][data-key="mood"]');
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
            mood: 'calm',
        });
        click('[data-form-field="mood"] [data-action="remove-field"]');
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
        });
    });

    it('cannot remove a locked or required field', () => {
        render({ health: 1, location: 'forest' }, FIELDS);
        expect(
            $('[data-form-field="location"] [data-action="remove-field"]')
        ).toBeNull();
        expect(
            $('[data-form-field="health"] [data-action="remove-field"]')
        ).toBeNull();
    });

    it('warns about a key the fields do not declare, and removes it', () => {
        const onChange = render(
            { health: 1, location: 'forest', energy: 2 },
            FIELDS
        );
        expect(get('[data-form-field="energy"]').textContent).toContain(
            'Not a field of this type'
        );
        click('[data-form-field="energy"] [data-action="remove-field"]');
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
        });
        expect($('[data-add-field]')).toBeNull();
    });

    it('edits a struct field as an object of its type, with fixed keys', () => {
        const fields: TFieldDesc[] = [
            ...FIELDS,
            {
                key: 'stats',
                type: { t: 'struct', name: 'TStats' },
                optional: true,
            },
        ];
        const onChange = render({ health: 1, location: 'forest' }, fields);
        click('[data-action="add-optional-field"][data-key="stats"]');
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
            stats: { strength: 0 },
        });

        const stats = '[data-form-field="stats"]';
        click(`${stats} [data-action="toggle-field"]`);
        expect($(`${stats} [data-action="show-add-field"]`)).toBeNull();
        expect($(`${stats} [data-add-field]`)).toBeNull();
        expect($(`${stats} [data-action="show-code"]`)).toBeNull();
        typeInto(
            get<HTMLInputElement>(`${stats} input[aria-label="strength"]`),
            '4'
        );
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
            stats: { strength: 4 },
        });
        click(`${stats} [data-action="add-optional-field"][data-key="title"]`);
        expect(onChange).toHaveBeenLastCalledWith({
            health: 1,
            location: 'forest',
            stats: { strength: 4, title: '' },
        });
    });

    it('validates the code of a struct field against its type', () => {
        render(
            { code: "{ health: 1, location: 'forest', stats: { luck: 1 } }" },
            [
                ...FIELDS,
                {
                    key: 'stats',
                    type: { t: 'struct', name: 'TStats' },
                    optional: false,
                },
            ]
        );
        const text = document.body.textContent ?? '';
        expect(text).toContain('stats.strength: Missing required field');
        expect(text).toContain('stats.luck: Unknown field');
    });

    it('adds a custom field with a picked type', () => {
        const onChange = render({ name: 'Axe' });
        expect(get<HTMLInputElement>('input[aria-label="name"]').value).toBe(
            'Axe'
        );
        expect($('[data-add-field]')).toBeNull();
        click('[data-action="show-add-field"]');
        const key = get<HTMLInputElement>('input[aria-label="New field name"]');
        typeInto(key, 'name');
        expect(document.body.textContent).toContain('Already there');
        typeInto(key, '2x');
        expect(document.body.textContent).toContain('Not an identifier');

        typeInto(key, 'damage');
        selectOption(
            get<HTMLSelectElement>('select[aria-label="New field type"]'),
            'number'
        );
        click('[data-action="add-custom-field"]');
        expect(onChange).toHaveBeenLastCalledWith({ name: 'Axe', damage: 0 });
        expect(get<HTMLInputElement>('input[aria-label="damage"]').value).toBe(
            '0'
        );
        expect($('[data-add-field]')).toBeNull();
    });

    const press = (key: string) =>
        fire(
            get('input[aria-label="New field name"]'),
            new KeyboardEvent('keydown', { key, bubbles: true })
        );

    it('adds a custom field on Enter and closes the row', () => {
        const onChange = render({ name: 'Axe' });
        click('[data-action="show-add-field"]');
        typeInto(
            get<HTMLInputElement>('input[aria-label="New field name"]'),
            'weight'
        );
        press('Enter');
        expect(onChange).toHaveBeenLastCalledWith({ name: 'Axe', weight: '' });
        expect($('[data-add-field]')).toBeNull();
        expect(rowKeys()).toEqual(['name', 'weight']);
    });

    it('keeps the row open on Enter while the key is invalid, and closes it on Escape', () => {
        const onChange = render({ name: 'Axe' });
        click('[data-action="show-add-field"]');
        typeInto(
            get<HTMLInputElement>('input[aria-label="New field name"]'),
            'name'
        );
        press('Enter');
        expect($('[data-add-field]')).toBeTruthy();
        press('Escape');
        expect($('[data-add-field]')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
        expect(get('[data-action="show-add-field"]')).toBeTruthy();
    });
});
