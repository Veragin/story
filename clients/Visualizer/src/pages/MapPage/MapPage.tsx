import { useEffect } from 'react';
import { useModules } from '../../app/useModules';
import { leaveGuard, PageContainer, storeUi, usePageStore } from '../../shell';
import { MapPageStore } from './MapPageStore';
import { MapPageContent } from './MapPageContent';
import { askDeleteLocation } from './mapDialogs';

export const MapPage = ({ mapId }: { mapId?: string }) => {
    const modules = useModules();
    const store = usePageStore(
        () =>
            new MapPageStore({
                modules,
                ui: storeUi,
                mapId,
                askDelete: askDeleteLocation,
            })
    );

    useEffect(
        () =>
            leaveGuard.register({
                label: _('Map'),
                isDirty: () => store.hasUnsavedChanges,
                save: async () => {
                    await store.flush();
                    return !store.hasUnsavedChanges;
                },
                autosaves: true,
            }),
        [store]
    );

    return (
        <PageContainer>
            <MapPageContent store={store} />
        </PageContainer>
    );
};
