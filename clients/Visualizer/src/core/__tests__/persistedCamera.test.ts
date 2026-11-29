// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getUiState, setUiState } from '../uiState';
import { loadCamera, persistCamera, type TPersistCameraOptions } from '../persistedCamera';

type TState = { x: number; zoom: number };

const isState = (v: unknown): v is TState =>
    typeof v === 'object' && v !== null && 'x' in v && typeof v.x === 'number' && 'zoom' in v;

const createCamera = () => {
    const listeners = new Set<() => void>();
    let state: TState = { x: 0, zoom: 1 };
    return {
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        move: (next: TState) => {
            state = next;
            listeners.forEach((l) => l());
        },
        read: () => state,
        get listenerCount() {
            return listeners.size;
        },
    };
};

const setup = (onRelease: TPersistCameraOptions<TState>['onRelease'] = 'drop') => {
    const camera = createCamera();
    const release = persistCamera({ key: 'cam', delayMs: 250, camera, read: camera.read, onRelease });
    return { camera, release };
};

beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('loadCamera', () => {
    it('returns a stored camera that passes the guard', () => {
        setUiState('cam', { x: 3, zoom: 2 });
        expect(loadCamera('cam', isState)).toEqual({ x: 3, zoom: 2 });
    });

    it('returns null for a missing or invalid camera', () => {
        expect(loadCamera('cam', isState)).toBeNull();
        setUiState('cam', { y: 1 });
        expect(loadCamera('cam', isState)).toBeNull();
    });
});

describe('persistCamera', () => {
    it('writes the latest state once the delay has passed', async () => {
        const { camera } = setup();
        camera.move({ x: 1, zoom: 1 });
        camera.move({ x: 2, zoom: 1 });
        await vi.advanceTimersByTimeAsync(249);
        expect(getUiState('cam', null)).toBeNull();
        camera.move({ x: 3, zoom: 2 });
        await vi.advanceTimersByTimeAsync(1);
        expect(getUiState('cam', null)).toEqual({ x: 3, zoom: 2 });
    });

    it('writes at most once per delay during a continuous move, ending with the latest state', async () => {
        const { camera } = setup();
        const writes = vi.spyOn(Storage.prototype, 'setItem');
        for (let i = 1; i <= 10; i++) {
            camera.move({ x: i, zoom: 1 });
            await vi.advanceTimersByTimeAsync(100);
        }
        await vi.advanceTimersByTimeAsync(250);
        expect(writes.mock.calls.length).toBeLessThanOrEqual(5);
        expect(getUiState('cam', null)).toEqual({ x: 10, zoom: 1 });
        writes.mockRestore();
    });

    it('drop: release cancels a pending write and unsubscribes', async () => {
        const { camera, release } = setup('drop');
        camera.move({ x: 1, zoom: 1 });
        release();
        await vi.advanceTimersByTimeAsync(250);
        expect(getUiState('cam', null)).toBeNull();
        expect(camera.listenerCount).toBe(0);
    });

    it('save: release always writes the current state', () => {
        const { release } = setup('save');
        release();
        expect(getUiState('cam', null)).toEqual({ x: 0, zoom: 1 });
    });

    it('saveIfMoved: release writes only after a move', () => {
        const first = setup('saveIfMoved');
        first.release();
        expect(getUiState('cam', null)).toBeNull();

        const second = setup('saveIfMoved');
        second.camera.move({ x: 5, zoom: 1 });
        second.release();
        expect(getUiState('cam', null)).toEqual({ x: 5, zoom: 1 });
    });
});
