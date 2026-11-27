import { useEffect, useRef, useState } from 'react';
import { styled } from '@mui/material';
import { Tooltip } from '../../../components/Tooltip/Tooltip';
import type { AiModule } from '../../../modules/AiModule/AiModule';
import type { ChapterGraphStore } from '../ChapterGraphStore';
import { ChapterGraphView } from './ChapterGraphView';
import type { TGraphTooltip } from './graphTooltips';

type TProps = {
    store: ChapterGraphStore;
    ai: Pick<AiModule, 'suggest' | 'insertMention'>;
};

export const ChapterGraphCanvas = ({ store, ai }: TProps) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [tooltip, setTooltip] = useState<TGraphTooltip>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const view = new ChapterGraphView(canvas, store, {
            ai,
            onTooltip: setTooltip,
        });
        return () => view.destroy();
    }, [store, ai]);

    return (
        <SStage>
            <SCanvas ref={canvasRef} />
            {tooltip && (
                <Tooltip x={tooltip.x} y={tooltip.y} variant="compact">
                    {tooltip.text}
                </Tooltip>
            )}
        </SStage>
    );
};

const SStage = styled('div')`
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
`;

const SCanvas = styled('canvas')`
    display: block;
    width: 100%;
    height: 100%;
`;
