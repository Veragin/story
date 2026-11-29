import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Alert, Button } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { isPassageType, PASSAGE_TYPES, type TPassageType } from '@story/shared';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
import { FormAutocompleteInput } from '../../components/form/FormAutocompleteInput';
import { TitleIdInput } from '../../components/form/TitleIdInput';
import { useTitleId } from '../../components/form/useTitleId';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import type { ChapterGraphStore } from './ChapterGraphStore';
import { passageIdPrefix } from '../../domain/passageText';

const PASSAGE_TYPE_LABELS: Record<TPassageType, () => string> = {
    start: () => _('start — entry point of the chapter'),
    screen: () => _('screen — text with links'),
    linear: () => _('linear — description, then next'),
    redirect: () => _('redirect — automatic, by condition'),
    finish: () => _('finish — leave to another chapter'),
};

type TProps = {
    store: ChapterGraphStore;
    onClose: () => void;
    onCreated: (passageId: string) => void;
    onAddCharacter: () => Promise<string | null>;
};

export const AddPassageDialog = observer(
    ({ store, onClose, onCreated, onAddCharacter }: TProps) => {
        const characters = store.chapterCharacters;
        const [characterId, setCharacterId] = useState(characters[0]?.id ?? '');
        const [type, setType] = useState<TPassageType>('screen');
        const idPrefix = passageIdPrefix(store.chapterId, characterId);
        const isTaken = (id: string) =>
            store.passages.some((p) => p.passageId === idPrefix + id);
        const titleId = useTitleId('passage', isTaken);

        const addCharacter = async () => {
            const added = await onAddCharacter();
            if (added) setCharacterId(added);
        };

        const create = useCreateForm({
            id: { value: titleId.id, isTaken },
            invalid: characters.length === 0,
            submit: () =>
                store.actions.createPassage({
                    characterId,
                    localId: titleId.id,
                    type,
                    title: titleId.title.trim(),
                }),
            onCreated: (passage) => onCreated(passage.passageId),
        });

        return (
            <CreateDialog
                form={create}
                title={_('Add passage')}
                size="xs"
                onClose={onClose}
            >
                {characters.length === 0 ? (
                    <Alert
                        severity="info"
                        action={
                            <Button
                                color="inherit"
                                size="small"
                                onClick={() => void addCharacter()}
                            >
                                {_('Add character')}
                            </Button>
                        }
                    >
                        {_(
                            'This chapter has no characters yet. Use "Add character" first.'
                        )}
                    </Alert>
                ) : (
                    <>
                        <FormAutocompleteInput
                            label={_('Character')}
                            value={characterId}
                            onChange={(next) => setCharacterId(next ?? '')}
                            options={characters.map((c) => ({
                                id: c.id,
                                label: c.name,
                            }))}
                            actions={
                                <TooltipIconButton
                                    title={_('Add character')}
                                    icon={PersonAddIcon}
                                    data-action="add-character"
                                    onClick={() => void addCharacter()}
                                />
                            }
                            dataField="characterId"
                        />
                        <TitleIdInput
                            state={titleId}
                            label={_('Title')}
                            autoFocus
                            idPrefix={idPrefix}
                            idError={create.idError}
                        />
                        <FormAutocompleteInput
                            label={_('Type')}
                            value={type}
                            onChange={(next) => {
                                if (next && isPassageType(next)) setType(next);
                            }}
                            options={PASSAGE_TYPES.map((passageType) => ({
                                id: passageType,
                                label: PASSAGE_TYPE_LABELS[passageType](),
                            }))}
                            dataField="type"
                        />
                    </>
                )}
            </CreateDialog>
        );
    }
);
