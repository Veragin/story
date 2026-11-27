import { useEffect, useState } from 'react';
import { api, storyEvents } from '../../api';
import { useModules } from '../../app/useModules';
import { modals, PageContainer } from '../../shell';
import { MapPageStore } from './MapPageStore';
import { MapPageContent } from './MapPageContent';
import { askDeleteLocation } from './mapDialogs';

export const MapPage = ({ mapId }: { mapId?: string }) => {
    const modules = useModules();
    const [store, setStore] = useState<MapPageStore | null>(null);

    useEffect(() => {
        const s = new MapPageStore({
            api,
            modules,
            events: storyEvents,
            mapId,
            confirm: modals.confirm,
            askDelete: askDeleteLocation,
        });
        setStore(s);
        const release = s.start();
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            if (!s.hasUnsavedChanges) return;
            void s.flush();
            e.preventDefault();
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
            release();
        };
    }, [mapId, modules]);

    return (
        <PageContainer>
            {store && <MapPageContent store={store} />}
        </PageContainer>
    );
};
