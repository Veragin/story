import { useEffect, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { reaction } from 'mobx';
import { styled } from '@mui/material';
import { Scene } from '../../canvas';
import { modals } from '../../shell';
import { LocationsLayer } from './LocationsLayer';
import type { MapPageStore } from './MapPageStore';
import { MinimapInteraction } from './MinimapInteraction';

type TProps = {
    store: MapPageStore;
    onOpenLocation: (locationId: string) => void;
};

export const MapCanvas = observer(({ store, onOpenLocation }: TProps) => {
    const stageRef = useRef<HTMLDivElement>(null);
    const tilesRef = useRef<HTMLCanvasElement>(null);
    const sceneRef = useRef<HTMLCanvasElement>(null);
    const openRef = useRef(onOpenLocation);
    openRef.current = onOpenLocation;

    useEffect(() => {
        const stage = stageRef.current;
        const tilesCanvas = tilesRef.current;
        const sceneCanvas = sceneRef.current;
        if (!stage || !tilesCanvas || !sceneCanvas) return;

        const scene = new Scene(sceneCanvas, {
            camera: store.camera,
            editable: store.mode === 'locations',
        });
        const detachTiles = store.tiles.attach(tilesCanvas);
        const layer = new LocationsLayer(scene, store, (id) =>
            openRef.current(id)
        );
        const minimap = new MinimapInteraction(scene, store.tiles);

        const measure = () =>
            store.viewport.setSize({
                width: stage.clientWidth,
                height: stage.clientHeight,
            });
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
            minimap.destroy();
            layer.destroy();
            scene.destroy();
            detachTiles();
        };
    }, [store]);

    return (
        <SStage ref={stageRef}>
            <SCanvas ref={tilesRef} data-testid="map-tiles-canvas" />
            <SCanvas ref={sceneRef} data-testid="map-locations-canvas" />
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
