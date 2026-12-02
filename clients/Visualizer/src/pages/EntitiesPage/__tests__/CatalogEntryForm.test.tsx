import '@story/shared';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TUpdateEntityBody } from '@story/protocol';
import { StructureContext } from '../../../domain/structure/structureContext';
import {
    click,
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
import { CatalogEntryForm } from '../CatalogEntryForm';
import { CatalogFormStore } from '../CatalogFormStore';

describe('CatalogEntryForm', () => {
    let stores: TStartedMockModules;
    let store: CatalogFormStore;
    let release: () => void;

    beforeEach(async () => {
        sessionStorage.clear();
        stores = startMockModules();
        store = new CatalogFormStore({
            entities: stores.entities,
            events: stores.events,
        });
        release = store.start();
        await act(async () => {
            await settle();
            await store.show('races', 'elf');
        });
        await mountAsync(
            <StructureContext.Provider value={stores.structure}>
                <CatalogEntryForm
                    store={store}
                    type={stores.structure.type('Race')}
                />
            </StructureContext.Provider>
        );
    });

    afterEach(() => {
        unmount();
        release();
        stores.release();
    });

    it('edits the entry as the fields of its type and saves', async () => {
        expect(get('h2').textContent).toBe('Elf');
        typeInto(
            get<HTMLInputElement>('[data-form-field="strength"] input'),
            '7'
        );
        await act(async () => {
            click('[data-action="save"]');
            await settle();
        });
        expect(
            (
                await stores.api.apis.entities.getCatalogEntry({
                    name: 'races',
                    id: 'elf',
                })
            ).values
        ).toEqual({ name: 'Elf', strength: 7 });
    });

    it('links to its class and edits a struct field as a fixed-shape object', async () => {
        expect(get('a[href="#/structure/classes/Race"]').textContent).toBe(
            'Race'
        );
        const race = stores.structure.type('Race');
        await act(async () => {
            await stores.structure.updateType('Race', {
                version: race?.version ?? '',
                fields: [
                    ...(race?.fields ?? []),
                    {
                        key: 'stats',
                        type: { t: 'struct', name: 'TStats' },
                        optional: false,
                    },
                ],
            });
            await settle();
            await store.show('races', 'dwarf');
        });
        expect(
            (
                await stores.api.apis.entities.getCatalogEntry({
                    name: 'races',
                    id: 'dwarf',
                })
            ).values.stats
        ).toEqual({ strength: 0 });
        const stats = '[data-form-field="stats"]';
        click(`${stats} [data-action="toggle-field"]`);
        expect(document.querySelector(`${stats} [data-add-field]`)).toBeNull();
        typeInto(
            get<HTMLInputElement>(`${stats} input[aria-label="strength"]`),
            '9'
        );
        await act(async () => {
            click('[data-action="save"]');
            await settle();
        });
        expect(
            (
                await stores.api.apis.entities.getCatalogEntry({
                    name: 'races',
                    id: 'dwarf',
                })
            ).values
        ).toEqual({ name: 'Dwarf', strength: 5, stats: { strength: 9 } });
    });

    it('shows the cleared notice after a delete', async () => {
        const { api } = stores;
        const character = (
            await api.apis.structure.getStructure({})
        ).types.find((t) => t.name === 'Character');
        await api.apis.structure.updateType(
            { name: 'Character' },
            {
                version: character?.version ?? '',
                fields: [
                    {
                        key: 'race',
                        type: { t: 'ref', name: 'Race' },
                        optional: true,
                    },
                ],
            }
        );
        const thomas = await api.apis.entities.getEntity({
            kind: 'characters',
            id: 'thomas',
        });
        const elf: TUpdateEntityBody<'characters'> = {
            version: thomas.version,
            userFields: { race: 'elf' },
        };
        await api.apis.entities.updateEntity(
            { kind: 'characters', id: 'thomas' },
            elf
        );
        await act(async () => {
            await store.remove();
        });
        expect(get('[data-notice="cleared"]').textContent).toBe(
            'Deleted. Values cleared: 1characters/thomas race: removed'
        );
    });
});
