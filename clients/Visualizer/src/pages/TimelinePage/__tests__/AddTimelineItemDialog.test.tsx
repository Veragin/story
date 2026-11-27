// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockModules } from '../../../test-utils/mockModules';
import {
    click,
    get,
    mountAsync,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { TimelineStore } from '../TimelineStore';
import { createTestStoreUi } from '../../../test-utils/createTestStoreUi';
import { AddTimelineItemDialog } from '../AddTimelineItemDialog';

describe('AddTimelineItemDialog', () => {
    beforeEach(async () => {
        const { modules } = createMockModules();
        const store = new TimelineStore({
            modules,
            ui: createTestStoreUi(),
            openChapter: vi.fn(),
        });
        await store.load();
        await mountAsync(
            <AddTimelineItemDialog
                store={store}
                time={0}
                onCreated={vi.fn()}
                onClose={vi.fn()}
            />
        );
        click('[data-action="edit-id"]');
    });

    afterEach(unmount);

    const enterId = (id: string) =>
        typeInto(get<HTMLInputElement>('input[data-field="id"]'), id);
    const addButton = () =>
        get<HTMLButtonElement>('[role=dialog] button[type=submit]');
    const dialogText = () => get('[role=dialog]').textContent ?? '';

    it.each(['Intro', 'Hero', '_temp'])(
        'rejects %j like the server does',
        (id) => {
            enterId(id);
            expect(dialogText()).toContain('Start with a lower-case letter');
            click('[role=dialog] button[type=submit]');
            expect(addButton().disabled).toBe(true);
        }
    );

    it('rejects a dash with its own message', () => {
        enterId('my-chapter');
        expect(dialogText()).toContain('must not contain "-"');
        click('[role=dialog] button[type=submit]');
        expect(addButton().disabled).toBe(true);
    });

    it('accepts an id with an underscore', () => {
        enterId('my_chapter');
        expect(dialogText()).not.toContain('Start with a lower-case letter');
        expect(addButton().disabled).toBe(false);
    });
});
