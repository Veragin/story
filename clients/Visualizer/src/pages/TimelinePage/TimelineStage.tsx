import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { observer } from 'mobx-react-lite';
import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import { useVisualizerStore } from '../../app/timeManager';
import { HintText } from '../../components/feedback/HintText';
import { LoadErrorState } from '../../components/feedback/LoadErrorState';
import { LoadingState } from '../../components/feedback/LoadingState';
import type { TimelineStore } from './TimelineStore';
import { TimelineView, type TTimelineTooltip } from './canvas/TimelineView';
import { ChapterSidebar } from './ChapterSidebar';
import { openTrigger } from './timelineDialogs';

type TProps = {
    store: TimelineStore;
    viewRef: MutableRefObject<TimelineView | null>;
};

export const TimelineStage = observer(({ store, viewRef }: TProps) => {
    const { timeManager } = useVisualizerStore();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [tooltip, setTooltip] = useState<TTimelineTooltip>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const view = new TimelineView(canvas, store, {
            timeManager,
            onTooltip: setTooltip,
            onOpenTrigger: (triggerId) => openTrigger(store, triggerId),
        });
        viewRef.current = view;
        return () => {
            view.destroy();
            viewRef.current = null;
        };
    }, [store, timeManager, viewRef]);

    const selectedChapterId = store.selectedChapterId;
    const unplaced =
        store.unplaced.chapters.length + store.unplaced.triggers.length;

    return (
        <SStage>
            <SCanvas ref={canvasRef} />
            {tooltip && (
                <STooltip style={{ left: tooltip.x, top: tooltip.y }}>
                    <strong>{tooltip.title}</strong>
                    {tooltip.lines.map((line, i) => (
                        <div key={i}>{line}</div>
                    ))}
                </STooltip>
            )}
            {store.status === 'loading' && (
                <SStatus>
                    <LoadingState />
                </SStatus>
            )}
            {store.status === 'error' && (
                <SStatus>
                    <LoadErrorState
                        message={_(
                            'Could not load the timeline: %s',
                            store.loadError ?? ''
                        )}
                        onRetry={() => void store.load()}
                    />
                </SStatus>
            )}
            {unplaced > 0 && (
                <SHint>
                    {_(
                        '%d chapter(s) / trigger(s) have a computed time and are not shown',
                        unplaced
                    )}
                </SHint>
            )}
            {selectedChapterId && (
                <ChapterSidebar
                    key={selectedChapterId}
                    store={store}
                    chapterId={selectedChapterId}
                />
            )}
        </SStage>
    );
});

const SStage = styled('div')`
    position: relative;
    flex: 1;
    min-height: 0;
`;

const SCanvas = styled('canvas')`
    display: block;
    width: 100%;
    height: 100%;
`;

const STooltip = styled('div')`
    position: absolute;
    pointer-events: none;
    max-width: 320px;
    padding: 6px 10px;
    border-radius: 6px;
    background: ${({ theme }) => theme.palette.surface.overlay};
    color: ${({ theme }) => theme.palette.text.primary};
    font-size: ${({ theme }) => theme.typography.small.fontSize};
    white-space: pre-wrap;
    z-index: 2;
`;

const SStatus = styled('div')`
    position: absolute;
    top: ${spacingCss(2)};
    left: ${spacingCss(2)};
`;

const SHint = styled(HintText)`
    position: absolute;
    top: ${spacingCss(1)};
    right: ${spacingCss(1)};
    pointer-events: none;
`;
