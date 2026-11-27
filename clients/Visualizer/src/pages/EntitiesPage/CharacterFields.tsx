import { observer } from 'mobx-react-lite';
import type { TCharacterDto } from '@story/protocol';
import { FormImageEditor } from '../../features/ImageEditor/FormImageEditor';
import { FormMaybeCodeTextInput } from '../../features/valueEditors/maybeCode/FormMaybeCodeTextInput';
import { DataTypeField } from './DataTypeField';
import type { TEntityFieldsProps } from './TEntityFieldsProps';
import { ENTITY_TYPE_NAMES } from './entityFields';
import { InitField } from './InitField';
import { StartPassageField } from './StartPassageField';
import { UserFields } from './UserFields';

const TYPES = ENTITY_TYPE_NAMES.characters;

export const CharacterFields = observer(
    ({ store, structure, draft }: TEntityFieldsProps<TCharacterDto>) => (
        <>
            <FormMaybeCodeTextInput
                label={_('Name')}
                value={draft.name}
                onChange={(next) => store.setField('name', next)}
                diagnostics={store.exactDiagnostics('name')}
                dataField="name"
            />
            <FormMaybeCodeTextInput
                label={_('Description')}
                optional
                multiline
                value={draft.description}
                onChange={(next) => store.setField('description', next)}
                diagnostics={store.exactDiagnostics('description')}
                dataField="description"
            />
            <FormImageEditor
                label={_('Image')}
                api={store.entities.api}
                owner="characters"
                id={draft.id}
                value={draft.image}
                onChange={(next) => store.setField('image', next)}
                diagnostics={store.fieldDiagnostics('image')}
            />
            <StartPassageField store={store} character={draft} />
            <UserFields
                store={store}
                structure={structure}
                typeName={TYPES.entity}
                values={draft.userFields}
            />
            <InitField
                store={store}
                structure={structure}
                baseType={TYPES.data}
                dataType={draft.dataType}
                value={draft.init}
            />
            <DataTypeField
                store={store}
                entity={draft}
                dataType={draft.dataType}
                suffix="Character"
            />
        </>
    )
);
