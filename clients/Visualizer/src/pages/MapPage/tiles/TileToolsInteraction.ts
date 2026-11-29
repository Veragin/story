import type { ISceneInteraction, Scene, TPoint, TScenePointerEvent } from '../../../canvas';
import type { MapStore } from './MapStore';
import { computeTileIndex, isInsideMap } from './tileGeometry';

type THold = 'paint' | 'select' | 'pan';

const MAX_WHEEL_DELTA = 300;

export class TileToolsInteraction implements ISceneInteraction {
    readonly priority = 50;
    readonly buttons = [0, 1, 2];
    private hold: THold | null = null;
    private last: TPoint | null = null;
    private readonly disposers: (() => void)[];

    constructor(
        private readonly scene: Scene,
        private readonly mapStore: MapStore
    ) {
        this.disposers = [
            scene.addInteraction(this),
            scene.events.on('pointermove', ({ screen }) => {
                if (this.active) this.last = screen;
            }),
            // keyboard panning moves the camera under a still pointer: keep hover and painting in step
            scene.camera.subscribe(this.onCameraMove),
        ];
    }

    destroy = () => {
        this.hold = null;
        for (const d of this.disposers.splice(0)) d();
    };

    onPointerDown(e: TScenePointerEvent): boolean {
        if (!this.active) return false;
        this.last = e.screen;
        if (e.button === 1 || e.button === 2) {
            this.hold = 'pan';
        } else if (this.mapStore.tool === 'paint') {
            this.hold = 'paint';
            const tile = this.tileAt(e.screen);
            if (tile) this.mapStore.paint(tile);
        } else {
            this.hold = 'select';
        }
        return true;
    }

    onPointerMove(e: TScenePointerEvent): void {
        const prev = this.last ?? e.screen;
        this.last = e.screen;
        switch (this.hold) {
            case 'pan':
                this.scene.camera.panByScreen(e.screen.x - prev.x, e.screen.y - prev.y);
                break;
            case 'paint': {
                const tile = this.tileAt(e.screen);
                this.mapStore.setHoverTile(tile);
                if (tile) this.mapStore.paint(tile);
                break;
            }
            case 'select':
                this.mapStore.setHoverTile(this.tileAt(e.screen));
                break;
        }
    }

    onPointerUp(e: TScenePointerEvent): void {
        const hold = this.hold;
        this.hold = null;
        if (hold === 'select' && e.native.type === 'pointerup') this.mapStore.setSelectedTile(this.tileAt(e.screen));
    }

    onHover(e: TScenePointerEvent): void {
        if (!this.active) return;
        this.last = e.screen;
        this.mapStore.setHoverTile(this.isOnMinimap(e.screen) ? null : this.tileAt(e.screen));
    }

    onPointerLeave(): void {
        this.last = null;
        this.mapStore.setHoverTile(null);
    }

    onClick(): boolean {
        return this.active;
    }

    onDoubleClick(): boolean {
        return this.active;
    }

    onWheel(e: WheelEvent): boolean {
        if (!this.active || !e.shiftKey) return false;
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        // browsers turn Shift + wheel into a horizontal scroll
        const raw = e.deltaY === 0 ? e.deltaX : e.deltaY;
        const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, raw * unit));
        if (delta !== 0) this.mapStore.setBrushSize(this.mapStore.brushSize - Math.sign(delta));
        return true;
    }

    getCursor(): string | undefined {
        return this.active ? 'auto' : undefined;
    }

    private get active() {
        return this.mapStore.interactive && this.mapStore.data !== null;
    }

    private tileAt(screen: TPoint) {
        const map = this.mapStore.data;
        if (!map) return null;
        const world = this.scene.camera.screenToWorld(screen);
        const tile = computeTileIndex(world.x, world.y);
        return isInsideMap(map, tile) ? tile : null;
    }

    private isOnMinimap(screen: TPoint) {
        return this.mapStore.isOnMinimap(screen, this.scene.size);
    }

    private onCameraMove = () => {
        if (!this.active || !this.last || this.hold === 'pan') return;
        const capture = this.scene.input.capture;
        if (capture && capture !== this) return;
        const tile = this.tileAt(this.last);
        this.mapStore.setHoverTile(tile);
        if (this.hold === 'paint' && tile) this.mapStore.paint(tile);
    };
}
