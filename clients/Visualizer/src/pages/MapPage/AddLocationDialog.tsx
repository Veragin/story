import { observer } from 'mobx-react-lite';
import { Button, styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import { writeResult } from '../../core/http/writeResult';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import { HintText } from '../../components/feedback/HintText';
import { TitleIdInput } from '../../components/form/TitleIdInput';
import { useTitleId } from '../../components/form/useTitleId';
import type { MapPageStore } from './MapPageStore';

type TProps = {
    store: MapPageStore;
    onCreated: (id: string) => void;
    onClose: () => void;
};

export const AddLocationDialog = observer(
    ({ store, onCreated, onClose }: TProps) => {
        const prefix = store.locations.idPrefix;
        const isTaken = (localId: string) =>
            store.locations.byId.has(prefix + localId);
        const titleId = useTitleId('location', isTaken);
        const id = titleId.id && prefix + titleId.id;
        const name = titleId.title.trim();
        const unplaced = store.locations.unplaced;

        const create = useCreateForm({
            id: {
                value: id,
                isTaken: (candidate) => store.locations.byId.has(candidate),
            },
            submit: () =>
                writeResult(async () => {
                    const location = await store.locations.add({
                        id,
                        name: name || id,
                    });
                    return location.id;
                }),
            onCreated,
        });

        return (
            <CreateDialog
                form={create}
                title={_('Add location')}
                onClose={onClose}
            >
                <TitleIdInput
                    state={titleId}
                    label={_('Name')}
                    autoFocus
                    idError={create.idError}
                    idPrefix={prefix}
                    idHelperText={_(
                        'Becomes data/locations/<id>.location.ts; cannot be renamed later.'
                    )}
                    titleDataField="name"
                />
                {unplaced.length > 0 && (
                    <SPlace>
                        <HintText size="small">
                            {_(
                                'Or place an existing location that has no shape yet:'
                            )}
                        </HintText>
                        <SChoices>
                            {unplaced.map((l) => (
                                <Button
                                    key={l.id}
                                    size="small"
                                    variant="outlined"
                                    onClick={() => {
                                        store.locations.place(l.id);
                                        onClose();
                                    }}
                                >
                                    {store.locations.name(l.id)}
                                </Button>
                            ))}
                        </SChoices>
                    </SPlace>
                )}
            </CreateDialog>
        );
    }
);

const SPlace = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(1)};
`;

const SChoices = styled('div')`
    display: flex;
    flex-wrap: wrap;
    gap: ${spacingCss(1)};
`;
