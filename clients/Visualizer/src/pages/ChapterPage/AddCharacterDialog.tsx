import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Alert } from '@mui/material';
import { FormAutocompleteInput } from '../../components/form/FormAutocompleteInput';
import { FormTextInput } from '../../components/form/FormTextInput';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import type { ChapterGraphStore } from './ChapterGraphStore';

type TProps = {
    store: ChapterGraphStore;
    onClose: () => void;
    onAdded: (characterId: string) => void;
};

export const AddCharacterDialog = observer(
    ({ store, onClose, onAdded }: TProps) => {
        const options = store.availableCharacters;
        const [characterId, setCharacterId] = useState(options[0]?.id ?? '');
        const [startId, setStartId] = useState('intro');
        const create = useCreateForm({
            id: { value: startId, optional: true },
            invalid: !characterId,
            submit: () =>
                store.actions.addCharacter(characterId, startId || undefined),
            onCreated: () => onAdded(characterId),
        });

        return (
            <CreateDialog
                form={create}
                title={_('Add character to %s', store.chapterTitle)}
                size="xs"
                label={_('Add')}
                busyLabel={_('Adding…')}
                onClose={onClose}
            >
                {options.length === 0 ? (
                    <Alert severity="info">
                        {_('Every character is already in this chapter.')}
                    </Alert>
                ) : (
                    <FormAutocompleteInput
                        label={_('Character')}
                        value={characterId}
                        onChange={(next) => setCharacterId(next ?? '')}
                        options={options.map((c) => ({
                            id: c.id,
                            label: `${c.name} (${c.id})`,
                        }))}
                        dataField="characterId"
                    />
                )}
                <FormTextInput
                    label={_('Start passage id')}
                    value={startId}
                    error={create.idError}
                    helperText={_(
                        'Local id of the start passage (default intro)'
                    )}
                    onChange={(next) => setStartId((next ?? '').trim())}
                    dataField="startId"
                />
            </CreateDialog>
        );
    }
);
