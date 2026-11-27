import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { structNameError, type TStructTypeDto } from '@story/protocol';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import { FormTextInput } from '../../components/form/FormTextInput';
import { structNameMessage } from '../../domain/structure/structureRows';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { failureMessage } from '../../core/http/writeResult';

type TProps = {
    structure: StructureModule;
    owner?: string;
    onCreated: (type: TStructTypeDto) => void;
    onClose: () => void;
};

export const CreateTypeDialog = observer(
    ({ structure, owner, onCreated, onClose }: TProps) => {
        const [name, setName] = useState('');

        const trimmed = name.trim();
        const taken = [...structure.typeNames, ...structure.literalNames];
        const nameError = structNameError(trimmed, taken, 'type');
        const ownerFile = owner ? structure.type(owner)?.file : undefined;

        const create = useCreateForm({
            invalid: !!nameError,
            submit: () =>
                structure.createType({
                    kind: 'type',
                    name: trimmed,
                    fields: [],
                    ...(owner ? { owner } : {}),
                }),
            onCreated,
            describeFailure: (failure) =>
                failureMessage(failure, _('Not created: %s', trimmed)),
        });
        const showNameError = (create.touched || name !== '') && nameError;

        return (
            <CreateDialog
                form={create}
                title={
                    owner ? _('New private type of %s', owner) : _('New type')
                }
                onClose={onClose}
            >
                <FormTextInput
                    autoFocus
                    label={_('Name')}
                    value={name}
                    onChange={(next) => setName(next ?? '')}
                    error={
                        showNameError ? structNameMessage(showNameError) : null
                    }
                    helperText={
                        ownerFile
                            ? _('Goes into %s, usable only there', ownerFile)
                            : _(
                                  'Goes into types/%s.ts; a field of this type holds an object of its fields',
                                  trimmed || 'T…'
                              )
                    }
                    spellCheck={false}
                    dataField="name"
                />
            </CreateDialog>
        );
    }
);
