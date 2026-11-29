import type { ISceneInteraction, Scene, TPoint, TScenePointerEvent } from '../../../canvas';
import type { MapStore } from './MapStore';

export class MinimapInteraction implements ISceneInteraction {
    readonly priority = 100;
    private readonly offInteraction: () => void;

    constructor(
        private readonly scene: Scene,
        private readonly mapStore: MapStore
    ) {
        this.offInteraction = scene.addInteraction(this);
    }

    destroy = () => {
        this.offInteraction();
    };

    onPointerDown(e: TScenePointerEvent): boolean {
        if (!this.isOn(e.screen)) return false;
        this.mapStore.moveByMinimap(e.screen, this.scene.size);
        return true;
    }

    onPointerMove(e: TScenePointerEvent): void {
        this.mapStore.moveByMinimap(e.screen, this.scene.size);
    }

    onClick(e: TScenePointerEvent): boolean {
        return this.isOn(e.screen);
    }

    onDoubleClick(e: TScenePointerEvent): boolean {
        return this.isOn(e.screen);
    }

    getCursor(e: TScenePointerEvent): string | undefined {
        return this.isOn(e.screen) ? 'default' : undefined;
    }

    private isOn(screen: TPoint) {
        return this.mapStore.isOnMinimap(screen, this.scene.size);
    }
}
