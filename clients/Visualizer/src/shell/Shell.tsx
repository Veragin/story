import { lazy, Suspense, useEffect } from 'react';
import { styled } from '@mui/material';
import { Column, Row } from '@story/ui';
import { observer } from 'mobx-react-lite';
import { router, TRoute } from './router';
import { TopBar } from './TopBar';
import { ModalHost } from './ModalHost';
import { LoginPrompt } from './LoginPrompt';
import { LoadingState } from '../components/feedback/LoadingState';
import { MapPage } from '../pages/MapPage/MapPage';
import { TimelinePage } from '../pages/TimelinePage/TimelinePage';
import { ChapterPage } from '../pages/ChapterPage/ChapterPage';
import { EntitiesPage } from '../pages/EntitiesPage/EntitiesPage';
import { StructurePage } from '../pages/StructurePage/StructurePage';
import { SettingsPage } from '../pages/SettingsPage/SettingsPage';
import { StructureContext } from '../domain/structure/structureContext';
import { useModules } from '../app/useModules';
import { aiStore } from '../context';
import { AiSidebar } from '../features/AiSidebar/AiSidebar';

// CodeMirror stays out of the main bundle until the tab opens
const EnginePage = lazy(async () => ({
    default: (await import('../pages/EnginePage/EnginePage')).EnginePage,
}));

// dev-only, kept out of the main bundle
const CanvasPlayground = lazy(async () => ({
    default: (await import('../canvas/playground/CanvasPlayground'))
        .CanvasPlayground,
}));
const InputsPlayground = lazy(async () => ({
    default: (await import('../dev/InputsPlayground')).InputsPlayground,
}));

const renderPage = (route: TRoute) => {
    switch (route.page) {
        case 'map':
            return <MapPage key={route.mapId} mapId={route.mapId} />;
        case 'timeline':
            return <TimelinePage />;
        case 'chapter':
            return (
                <ChapterPage
                    key={route.chapterId}
                    chapterId={route.chapterId}
                />
            );
        case 'entities':
            return <EntitiesPage kind={route.kind} id={route.id} />;
        case 'catalog':
            return <EntitiesPage catalog={route.catalog} id={route.id} />;
        case 'structure':
            return <StructurePage section={route.section} name={route.name} />;
        case 'engine':
            return <EnginePage section={route.section} />;
        case 'settings':
            return <SettingsPage section={route.section} />;
        case 'canvas':
            return <CanvasPlayground />;
        case 'inputs':
            return <InputsPlayground />;
    }
};

export const Shell = observer(() => {
    const { structure } = useModules();
    useEffect(() => {
        router.start();
        return () => router.stop();
    }, []);

    return (
        <SRoot>
            <TopBar />
            <StructureContext.Provider value={structure}>
                <SMain>
                    {aiStore.visible && <AiSidebar store={aiStore} />}
                    <SPage>
                        <Suspense fallback={<LoadingState />}>
                            {renderPage(router.route)}
                        </Suspense>
                    </SPage>
                </SMain>
                <ModalHost />
            </StructureContext.Provider>
            <LoginPrompt />
        </SRoot>
    );
});

const SRoot = styled(Column)`
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background-color: #000;
`;

const SMain = styled(Row)`
    flex: 1;
    min-height: 0;
`;

const SPage = styled(Column)`
    flex: 1;
    min-width: 0;
    min-height: 0;
    position: relative;
    overflow: hidden;
    align-items: stretch;
`;
