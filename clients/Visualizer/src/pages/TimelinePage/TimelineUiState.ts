import { makeAutoObservable, observable } from 'mobx';
import { getUiState, setUiState } from '../../core/uiState';
import { loadCamera, persistCamera, type TCameraSource } from '../../core/persistedCamera';
import { clampPxPerSecond, DEFAULT_PX_PER_SECOND, timeToX, xToTime } from './canvas/timeScale';
import {
    CAMERA_SAVE_MS,
    DEFAULT_TOGGLES,
    UI_KEYS,
    type TTimelineCamera,
    type TTimelineSelection,
    type TTimelineToggles,
} from './timelineTypes';

type TTimelineUiStateOptions = {
    isChapterVisible: (chapterId: string) => boolean;
};

const isTimelineCamera = (v: unknown): v is TTimelineCamera =>
    typeof v === 'object' && v !== null && 'x' in v && 'y' in v && Number.isFinite(v.x) && Number.isFinite(v.y);

export class TimelineUiState {
    pps: number;
    showConnections: boolean;
    showTriggers: boolean;
    characterId: string | null;
    selected: TTimelineSelection;

    readonly savedCamera: TTimelineCamera | null;

    private readonly isChapterVisible: TTimelineUiStateOptions['isChapterVisible'];

    constructor({ isChapterVisible }: TTimelineUiStateOptions) {
        this.isChapterVisible = isChapterVisible;
        const toggles = { ...DEFAULT_TOGGLES, ...getUiState<Partial<TTimelineToggles>>(UI_KEYS.toggles, {}) };
        this.pps = clampPxPerSecond(Number(toggles.pps) || DEFAULT_PX_PER_SECOND);
        this.showConnections = toggles.showConnections !== false;
        this.showTriggers = toggles.showTriggers !== false;
        this.characterId = typeof toggles.characterId === 'string' ? toggles.characterId : null;
        this.selected = getUiState<TTimelineSelection>(UI_KEYS.selected, null);
        this.savedCamera = loadCamera(UI_KEYS.camera, isTimelineCamera);

        makeAutoObservable<TimelineUiState, 'isChapterVisible'>(
            this,
            { isChapterVisible: false, selected: observable.ref },
            { autoBind: true }
        );
    }

    timeToX = (seconds: number) => timeToX(seconds, this.pps);
    xToTime = (x: number) => xToTime(x, this.pps);

    setPps = (pps: number) => {
        this.pps = clampPxPerSecond(pps);
        this.saveToggles();
        return this.pps;
    };

    select = (selection: TTimelineSelection) => {
        this.selected = selection;
        setUiState(UI_KEYS.selected, selection ?? undefined);
    };

    isSelected = (kind: NonNullable<TTimelineSelection>['kind'], id: string) =>
        this.selected?.kind === kind && this.selected.id === id;

    toggleConnections = () => {
        this.showConnections = !this.showConnections;
        this.saveToggles();
    };

    toggleTriggers = () => {
        this.showTriggers = !this.showTriggers;
        if (!this.showTriggers && this.selected?.kind === 'trigger') this.select(null);
        this.saveToggles();
    };

    revealTriggers = () => {
        this.showTriggers = true;
    };

    setCharacter = (characterId: string | null) => {
        this.characterId = characterId;
        if (this.selected?.kind === 'chapter' && !this.isChapterVisible(this.selected.id)) this.select(null);
        this.saveToggles();
    };

    persistCamera = (camera: TCameraSource & TTimelineCamera): (() => void) =>
        persistCamera({
            key: UI_KEYS.camera,
            delayMs: CAMERA_SAVE_MS,
            camera,
            read: () => ({ x: camera.x, y: camera.y }),
            onRelease: 'drop',
        });

    private saveToggles() {
        setUiState<TTimelineToggles>(UI_KEYS.toggles, {
            showConnections: this.showConnections,
            showTriggers: this.showTriggers,
            characterId: this.characterId,
            pps: this.pps,
        });
    }
}
