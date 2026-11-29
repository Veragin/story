import { getUiState, setUiState } from './uiState';

export type TCameraSource = { subscribe: (listener: () => void) => () => void };

export type TPersistCameraOptions<T> = {
    key: string;
    delayMs: number;
    camera: TCameraSource;
    read: () => T;
    onRelease: 'save' | 'saveIfMoved' | 'drop';
};

export const loadCamera = <T>(key: string, isCamera: (value: unknown) => value is T): T | null => {
    const saved = getUiState<unknown>(key, null);
    return isCamera(saved) ? saved : null;
};

export const persistCamera = <T>({ key, delayMs, camera, read, onRelease }: TPersistCameraOptions<T>): (() => void) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let moved = false;
    const unsubscribe = camera.subscribe(() => {
        moved = true;
        if (timer) return;
        timer = setTimeout(() => {
            timer = null;
            setUiState(key, read());
        }, delayMs);
    });
    return () => {
        unsubscribe();
        if (timer) clearTimeout(timer);
        timer = null;
        if (onRelease === 'save' || (onRelease === 'saveIfMoved' && moved)) setUiState(key, read());
    };
};
