import { reaction } from 'mobx';
import type { Scene } from '../../../canvas';
import type { MapStore } from './MapStore';
import { MinimapInteraction } from './MinimapInteraction';
import { drawMinimap, drawTileGrid, drawTileHighlights } from './tileDraw';
import { TileToolsInteraction } from './TileToolsInteraction';

export class TilesLayer {
    private readonly tools: TileToolsInteraction;
    private readonly minimap: MinimapInteraction;
    private readonly disposers: (() => void)[];

    constructor(
        readonly scene: Scene,
        private readonly mapStore: MapStore
    ) {
        this.minimap = new MinimapInteraction(scene, mapStore);
        this.tools = new TileToolsInteraction(scene, mapStore);
        this.disposers = [
            scene.addDrawHook(this.drawGrid, 'before'),
            scene.addDrawHook(this.drawMinimap, 'screen'),
            reaction(
                () => [
                    mapStore.revision,
                    mapStore.data,
                    mapStore.tool,
                    mapStore.brushSize,
                    mapStore.showMinimap,
                    mapStore.selectedTile,
                    mapStore.hoverTile,
                    mapStore.interactive,
                ],
                () => scene.invalidate()
            ),
        ];
    }

    destroy = () => {
        for (const d of this.disposers.splice(0)) d();
        this.tools.destroy();
        this.minimap.destroy();
    };

    private drawGrid = (ctx: CanvasRenderingContext2D) => {
        const { mapStore, scene } = this;
        const map = mapStore.data;
        if (!map) return;
        ctx.save();
        drawTileGrid(ctx, map, scene.camera, scene.size);
        if (mapStore.interactive) {
            const { hoverTile: hover, selectedTile: selected, tool, brushSize } = mapStore;
            drawTileHighlights(ctx, map, { hover, selected, tool, brushSize }, scene.camera.zoom);
        }
        ctx.restore();
    };

    private drawMinimap = (ctx: CanvasRenderingContext2D) => {
        const map = this.mapStore.data;
        if (!map || !this.mapStore.showMinimap) return;
        ctx.save();
        drawMinimap(ctx, map, this.scene.camera, this.scene.size);
        ctx.restore();
    };
}
