import { useRef } from 'react';
import { useModules } from '../../app/useModules';
import {
    PageContainer,
    router,
    storeUi,
    useKey,
    usePageStore,
} from '../../shell';
import { TimelineStore } from './TimelineStore';
import type { TimelineView } from './canvas/TimelineView';
import { TimelineControlBar } from './TimelineControlBar';
import { TimelineStage } from './TimelineStage';
import { askAddTimelineItem } from './timelineDialogs';

export const TimelinePage = () => {
    const modules = useModules();
    const store = usePageStore(
        () =>
            new TimelineStore({
                modules,
                ui: storeUi,
                openChapter: (chapterId) =>
                    router.navigate({ page: 'chapter', chapterId }),
            })
    );
    const viewRef = useRef<TimelineView | null>(null);

    useKey(['Delete', 'Backspace'], () => {
        if (!store.uiState.selected) return false;
        void store.deleteSelected();
        return true;
    });

    const openAdd = () => {
        void askAddTimelineItem(store, viewRef.current?.viewCenterTime() ?? 0);
    };

    return (
        <PageContainer>
            <TimelineControlBar store={store} onAdd={openAdd} />
            <TimelineStage store={store} viewRef={viewRef} />
        </PageContainer>
    );
};
