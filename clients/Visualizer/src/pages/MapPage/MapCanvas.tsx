import { useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { reaction } from 'mobx';
import { styled } from '@mui/material';
import { Scene } from '../../canvas';
import { modals } from '../../shell';
import { LocationsLayer } from './LocationsLayer';
import type { MapPageStore } from './MapPageStore';
import { TilesLayer } from './tiles/TilesLayer';

const MAP_BACKGROUND = '#000';

type TProps = {
    store: MapPageStore;
    onOpenLocation: (locationId: string) => void;
};

export const MapCanvas = observer(({ store, onOpenLocation }: TProps) => {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const openRef = useRef(onOpenLocation);
    openRef.current = onOpenLocation;

    useEffect(() => {
        const stage = stageRef.current;
        const canvas = canvasRef.current;
        if (!stage || !canvas) return;

        const scene = new Scene(canvas, {
            camera: store.camera,
            editable: store.mode === 'locations',
            background: MAP_BACKGROUND,
            autoResize: false,
        });
        const tiles = new TilesLayer(scene, store.tiles);
        const layer = new LocationsLayer(scene, store, (id) =>
            openRef.current(id)
        );

        const measure = () => {
            const size = {
                width: stage.clientWidth,
                height: stage.clientHeight,
            };
            scene.resize(size);
            store.viewport.setSize(size);
        };
        measure();
        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(measure)
                : null;
        observer?.observe(stage);
        const offModal = reaction(
            () => modals.isOpen,
            (open) => (scene.input.keyboardPan = !open),
            { fireImmediately: true }
        );

        return () => {
            offModal();
            observer?.disconnect();
            layer.destroy();
            tiles.destroy();
            scene.destroy();
        };
    }, [store]);

    return (
        <SStage ref={stageRef}>
            <SCanvas ref={canvasRef} data-testid="map-canvas" />
        </SStage>
    );
});

const SStage = styled('div')`
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background-color: ${({ theme }) => theme.palette.common.black};
`;

const SCanvas = styled('canvas')`
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
`;
