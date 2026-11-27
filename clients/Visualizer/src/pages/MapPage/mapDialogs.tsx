import { modals } from '../../shell';
import { AddLocationDialog } from './AddLocationDialog';
import { DeleteLocationDialog } from './DeleteLocationDialog';
import { MapHelpDialog } from './MapHelpDialog';
import { MapSizeDialog } from './MapSizeDialog';
import type { MapPageStore } from './MapPageStore';
import type {
    TDeleteLocationChoice,
    TDeleteLocationRequest,
    TMapSize,
} from './mapTypes';

export const askMapSize = (locationName: string) =>
    modals.ask<TMapSize | null>(
        (answer) => (
            <MapSizeDialog
                locationName={locationName}
                onConfirm={answer}
                onClose={() => answer(null)}
            />
        ),
        null
    );

export const askDeleteLocation = (request: TDeleteLocationRequest) =>
    modals.ask<TDeleteLocationChoice | null>(
        (answer) => (
            <DeleteLocationDialog
                request={request}
                onDelete={answer}
                onClose={() => answer(null)}
            />
        ),
        null
    );

export const openAddLocation = (store: MapPageStore) =>
    modals.open((close) => (
        <AddLocationDialog store={store} onCreated={close} onClose={close} />
    ));

export const openMapHelp = () =>
    modals.open((close) => <MapHelpDialog onClose={close} />);
