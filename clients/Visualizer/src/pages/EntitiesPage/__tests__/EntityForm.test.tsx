// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMockSeed, type TMockBackend } from '../../../app/mockBackend';
import { ModulesContext } from '../../../app/useModules';
import { createMockModules } from '../../../test-utils/mockModules';
import { entityOfKind } from '../../../test-utils/narrow';
import { StructureContext } from '../../../domain/structure/structureContext';
import {
    $,
    $$,
    click,
    flush,
    get,
    mountAsync,
    selectOption,
    typeInto,
    unmount,
} from '../../../test-utils/dom';
import { EntitiesModule } from '../../../modules/EntitiesModule/EntitiesModule';
import { StructureModule } from '../../../modules/StructureModule/StructureModule';
import { EntityForm } from '../EntityForm';
import { EntityFormStore } from '../EntityFormStore';

const seedWithUserFields = () => {
    const seed = createMockSeed();
    const character = seed.structure.types.find(
        (type) => type.name === 'Character'
    );
    character?.fields.push(
        { key: 'energy', type: { t: 'number' }, optional: false },
        { key: 'nickname', type: { t: 'string' }, optional: true }
    );
    seed.characters = seed.characters.map((c) => ({
        ...c,
        userFields: { energy: 5 },
    }));
    return seed;
};

describe('EntityForm', () => {
    let api: TMockBackend;
    let entities: EntitiesModule;
    let structure: StructureModule;
    let store: EntityFormStore;
    let release: () => void;

    beforeEach(async () => {
        sessionStorage.clear();
        const mock = createMockModules({ seed: seedWithUserFields() });
        const events = mock.events;
        api = mock.api;
        entities = new EntitiesModule({
            api: api.apis.entities,
            story: mock.modules.story,
            chapters: mock.modules.chapter,
            events,
        });
        structure = new StructureModule({
            api: api.apis.structure,
            events,
            entities,
        });
        store = new EntityFormStore({ entities, events, persist: false });
        const releaseStructure = structure.start();
        const dispose = store.start();
        release = () => {
            dispose();
            releaseStructure();
        };
        await act(() => store.show('characters', 'thomas'));
        await act(() => structure.load());
        await mountAsync(
            <ModulesContext.Provider value={mock.modules}>
                <StructureContext.Provider value={structure}>
                    <EntityForm store={store} structure={structure} />
                </StructureContext.Provider>
            </ModulesContext.Provider>
        );
    });

    afterEach(() => {
        unmount();
        release();
    });

    it('renders the user fields of Character and the init fields of TCharacterData + the data type', () => {
        const labels = $$('[data-form-field]').map(
            (el) => el.dataset.formField
        );
        expect(labels).toEqual(
            expect.arrayContaining([
                'Name',
                'Start passage',
                'energy',
                'nickname',
                'Init',
                'health',
                'inventory',
            ])
        );
        expect(
            get('[data-form-field="Init"] [data-key="knowsMagic"]')
        ).toBeTruthy();
    });

    it('saves a user field and removes an optional one with null', async () => {
        typeInto(
            get<HTMLInputElement>('[data-form-field="energy"] input'),
            '7'
        );
        click('[data-form-field="nickname"] [data-action="add-field"]');
        typeInto(
            get<HTMLInputElement>('[data-form-field="nickname"] input'),
            'Tom'
        );
        expect(store.changes).toEqual({
            userFields: { energy: 7, nickname: 'Tom' },
        });
        await act(() => store.resource.save());
        let saved = entityOfKind(
            'characters',
            await api.apis.entities.getEntity({
                kind: 'characters',
                id: 'thomas',
            })
        );
        expect(saved.userFields).toEqual({ energy: 7, nickname: 'Tom' });

        click('[data-form-field="nickname"] [data-action="remove-field"]');
        expect(store.changes).toEqual({
            userFields: { energy: 7, nickname: null },
        });
        await act(() => store.resource.save());
        saved = entityOfKind(
            'characters',
            await api.apis.entities.getEntity({
                kind: 'characters',
                id: 'thomas',
            })
        );
        expect(saved.userFields).toEqual({ energy: 7 });
    });

    it('edits the data type as a structure and the init fields follow it', async () => {
        click(
            '[data-form-section="dataType"] [data-action="add-structure-field"]'
        );
        const dataType = entityOfKind(
            'characters',
            store.resource.draft
        ).dataType;
        expect(dataType?.fields?.map((f) => f.key)).toEqual([
            'knowsMagic',
            'field',
        ]);
        expect(dataType?.code).toBe('{ knowsMagic: boolean; field: string }');
        await flush();
        expect($('[data-form-field="Init"] [data-key="field"]')).toBeTruthy();
    });

    it('offers class and type fields in the data type, written as the id type and the type name', () => {
        const section = '[data-form-section="dataType"]';
        click(`${section} [data-action="add-structure-field"]`);
        const kind = () =>
            get<HTMLSelectElement>(
                `${section} select[aria-label="field type"]`
            );
        selectOption(kind(), 'ref');
        expect(
            entityOfKind('characters', store.resource.draft).dataType?.code
        ).toBe('{ knowsMagic: boolean; field: TLocationId }');
        selectOption(kind(), 'struct');
        expect(
            entityOfKind('characters', store.resource.draft).dataType?.code
        ).toBe('{ knowsMagic: boolean; field: TStats }');
    });
});
