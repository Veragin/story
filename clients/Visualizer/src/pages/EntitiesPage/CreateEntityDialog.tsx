import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import type { TEntityDto, TEntityKind } from '@story/protocol';
import { writeResult } from '../../core/http/writeResult';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import { ErrorAlert } from '../../components/feedback/ErrorAlert';
import { FormAutocompleteInput } from '../../components/form/FormAutocompleteInput';
import { FormTextInput } from '../../components/form/FormTextInput';
import { TitleIdInput } from '../../components/form/TitleIdInput';
import { useTitleId } from '../../components/form/useTitleId';
import { optionsOf } from '../../domain/structure/option';
import type { EntitiesModule } from '../../modules/EntitiesModule/EntitiesModule';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import {
    buildCreateBody,
    createFields,
    ENTITY_TYPE_NAMES,
    isEntityIdTaken,
    itemSourceForType,
    type TCreateForm,
} from './entityFields';

const TITLE: Record<TEntityKind, () => string> = {
    characters: () => _('New character'),
    npcs: () => _('New NPC'),
    locations: () => _('New location'),
    items: () => _('New item'),
};

type TProps = {
    kind: TEntityKind;
    entities: EntitiesModule;
    structure: StructureModule;
    onCreated: (entity: TEntityDto) => void;
    onClose: () => void;
};

type TFormFields = Omit<TCreateForm, 'id' | 'name'>;

const ITEM_TYPE_LITERAL = 'TItemType';

const itemTypeLiteral = (structure: StructureModule): string => {
    const type = structure
        .fieldsOf(ENTITY_TYPE_NAMES.items.entity)
        .find((field) => field.key === 'type')?.type;
    return type?.t === 'literal' ? type.name : ITEM_TYPE_LITERAL;
};

export const CreateEntityDialog = observer(
    ({ kind, entities, structure, onCreated, onClose }: TProps) => {
        const typeLiteral = itemTypeLiteral(structure);
        const typeOptions = structure.literalValues(typeLiteral);
        const [form, setForm] = useState<TFormFields>(() => ({
            description: '',
            type: typeOptions.includes('value')
                ? 'value'
                : (typeOptions[0] ?? 'value'),
        }));
        const fields = createFields(kind);
        const existingIds = entities.idsOf(kind);
        const isTaken = (id: string) => isEntityIdTaken(id, existingIds);
        const titleId = useTitleId(
            ENTITY_TYPE_NAMES[kind].entity.toLowerCase(),
            isTaken
        );
        const descriptionMissing =
            fields.description === 'required' && form.description.trim() === '';

        const create = useCreateForm({
            id: { value: titleId.id, isTaken },
            invalid: descriptionMissing,
            submit: () =>
                writeResult(() =>
                    entities.create(
                        kind,
                        buildCreateBody(kind, {
                            ...form,
                            id: titleId.id,
                            name: titleId.title,
                        })
                    )
                ),
            onCreated,
        });

        const set = (patch: Partial<TFormFields>) =>
            setForm((f) => ({ ...f, ...patch }));

        return (
            <CreateDialog form={create} title={TITLE[kind]()} onClose={onClose}>
                <TitleIdInput
                    state={titleId}
                    label={_('Name')}
                    autoFocus
                    idError={create.idError}
                    idHelperText={_(
                        'Used in code and file names; cannot be changed later.'
                    )}
                    titleDataField="name"
                />
                {fields.description !== 'none' && (
                    <FormTextInput
                        label={_('Description')}
                        multiline
                        value={form.description}
                        onChange={(description = '') => set({ description })}
                        error={
                            create.touched && descriptionMissing
                                ? _('Required')
                                : null
                        }
                        dataField="description"
                    />
                )}
                {fields.type && (
                    <FormAutocompleteInput
                        label={_('Type')}
                        value={form.type}
                        onChange={(type) => set({ type: type ?? form.type })}
                        options={optionsOf(typeOptions)}
                        onCreateOption={(value) =>
                            structure.addLiteralValue(typeLiteral, value)
                        }
                        helperText={_(
                            'Goes into data/items/%s.ts',
                            itemSourceForType(form.type)
                        )}
                        dataField="type"
                    />
                )}
                {fields.type && (
                    <ErrorAlert
                        error={structure.writeError}
                        onClose={structure.dismissWriteError}
                    />
                )}
            </CreateDialog>
        );
    }
);
