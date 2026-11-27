import { useEffect, useState } from 'react';
import { useModules } from '../../app/useModules';
import { leaveGuard, modals, PageContainer } from '../../shell';
import { MapPageStore } from './MapPageStore';
import { MapPageContent } from './MapPageContent';
import { askDeleteLocation } from './mapDialogs';

export const MapPage = ({ mapId }: { mapId?: string }) => {
    const modules = useModules();
    const [store, setStore] = useState<MapPageStore | null>(null);

    useEffect(() => {
        const s = new MapPageStore({
            modules,
            events: modules.events,
            mapId,
            confirm: modals.confirm,
            askDelete: askDeleteLocation,
        });
        setStore(s);
        const release = s.start();
        const unregister = leaveGuard.register({
            label: _('Map'),
            isDirty: () => s.hasUnsavedChanges,
            save: async () => {
                await s.flush();
                return !s.hasUnsavedChanges;
            },
            autosaves: true,
        });
        return () => {
            unregister();
            release();
        };
    }, [mapId, modules]);

    return (
        <PageContainer>
            {store && <MapPageContent store={store} />}
        </PageContainer>
    );
};
