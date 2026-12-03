// @vitest-environment jsdom
import '@story/shared'; // installs the global `_`
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TDataTypeDto, TDiagnosticDto } from '@story/protocol';
import { $, click, get, mount, unmount } from '../../../test-utils/dom';
import { DataTypeSummary } from '../DataTypeSummary';

const DATA_TYPE: TDataTypeDto = {
    name: 'TForestChapterData',
    code: '{ a: number; b: string }',
    fields: [
        { key: 'a', type: { t: 'number' }, optional: false },
        { key: 'b', type: { t: 'string' }, optional: false },
    ],
};

const DIAGNOSTIC: TDiagnosticDto = {
    file: 'f.ts',
    line: 1,
    column: 1,
    message: 'Bad type',
};

describe('DataTypeSummary', () => {
    afterEach(unmount);

    it('summarizes the data type and opens the editor', () => {
        const onEdit = vi.fn();
        mount(
            <DataTypeSummary
                value={DATA_TYPE}
                diagnostics={[]}
                onEdit={onEdit}
            />
        );
        const summary = get('[data-data-type-summary]');
        expect(summary.textContent).toContain('TForestChapterData · 2 fields');
        expect(summary.dataset.error).toBeUndefined();
        expect($('[data-diagnostics-count]')).toBeNull();
        expect(get('[data-action="edit-data-type"]').textContent).toBe('Edit…');
        click('[data-action="edit-data-type"]');
        expect(onEdit).toHaveBeenCalledOnce();
    });

    it('offers to add a data type when there is none', () => {
        mount(
            <DataTypeSummary
                value={undefined}
                diagnostics={[]}
                onEdit={vi.fn()}
            />
        );
        expect(
            get('[data-action="edit-data-type"]').getAttribute('aria-label')
        ).toBe('Add data type');
    });

    it('flags data type diagnostics outside the dialog', () => {
        mount(
            <DataTypeSummary
                value={DATA_TYPE}
                diagnostics={[DIAGNOSTIC]}
                onEdit={vi.fn()}
            />
        );
        expect(get('[data-data-type-summary]').dataset.error).toBe('true');
        expect(get('[data-diagnostics-count]').textContent).toBe('1 error');
    });
});
