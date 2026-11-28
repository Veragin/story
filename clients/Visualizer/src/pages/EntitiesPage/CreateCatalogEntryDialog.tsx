import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
    isCode,
    isValueRecord,
    typeDefault,
    type TCatalogEntryDto,
    type TStructTypeDto,
    type TValueRecord,
} from '@story/protocol';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import { ObjectEditor } from '../../features/valueEditors/ObjectEditor/ObjectEditor';
import { FormTextInput } from '../../components/form/FormTextInput';
import { typeContextOf } from '../../domain/structure/structureContext';
import type { EntitiesModule } from '../../modules/EntitiesModule/EntitiesModule';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { writeResult } from '../../core/http/writeResult';
import { failureText, type TWriteFailure } from '../../utils/writeFailure';
import { isEntityIdTaken } from './entityFields';

type TProps = {
    type: TStructTypeDto;
    catalog: string;
    entities: EntitiesModule;
    structure: StructureModule;
    onCreated: (entry: TCatalogEntryDto) => void;
    onClose: () => void;
};

const initialValues = (
    type: TStructTypeDto,
    structure: StructureModule
): TValueRecord => {
    const values = typeDefault(
        { t: 'object', fields: type.fields },
        typeContextOf(structure)
    );
    return isValueRecord(values) ? values : {};
};

const describeFailure = (failure: TWriteFailure) =>
    failure.status === 'invalid'
        ? failure.diagnostics
              .map((d) => `${d.field ?? d.file}: ${d.message}`)
              .join('\n')
        : failureText(failure);

export const CreateCatalogEntryDialog = observer(
    ({ type, catalog, entities, structure, onCreated, onClose }: TProps) => {
        const [id, setId] = useState('');
        const [values, setValues] = useState(() =>
            initialValues(type, structure)
        );

        const existingIds = entities
            .catalogOf(catalog)
            .map((entry) => entry.id);

        const create = useCreateForm({
            id: {
                value: id.trim(),
                isTaken: (candidate) => isEntityIdTaken(candidate, existingIds),
            },
            submit: () =>
                writeResult(() =>
                    entities.createCatalogEntry(catalog, {
                        id: id.trim(),
                        values,
                    })
                ),
            onCreated,
            describeFailure,
        });

        return (
            <CreateDialog
                form={create}
                title={_('New %s', type.name)}
                onClose={onClose}
            >
                <FormTextInput
                    autoFocus
                    spellCheck={false}
                    label={_('Id')}
                    value={id}
                    onChange={(next = '') => setId(next)}
                    error={create.idError}
                    helperText={_(
                        'The key in %s; stored as the value of %s fields.',
                        type.catalog?.file ?? catalog,
                        type.name
                    )}
                    dataField="id"
                />
                <ObjectEditor
                    ariaLabel={type.name}
                    value={values}
                    onChange={(next) => {
                        if (!isCode(next)) setValues(next);
                    }}
                    fields={type.fields}
                    hideViewToggle
                    dataField="values"
                />
            </CreateDialog>
        );
    }
);
