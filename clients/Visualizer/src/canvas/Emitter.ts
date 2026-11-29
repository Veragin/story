type TListeners<TEvents> = { [K in keyof TEvents]?: Set<(payload: TEvents[K]) => void> };

export class Emitter<TEvents extends { [K in keyof TEvents]: unknown }> {
    private listeners: TListeners<TEvents> = {};

    on<K extends keyof TEvents>(event: K, listener: (payload: TEvents[K]) => void): () => void {
        const set = this.listeners[event] ?? new Set();
        this.listeners[event] = set;
        set.add(listener);
        return () => this.off(event, listener);
    }

    off<K extends keyof TEvents>(event: K, listener: (payload: TEvents[K]) => void): void {
        this.listeners[event]?.delete(listener);
    }

    emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
        const set = this.listeners[event];
        if (!set) return;
        for (const listener of [...set]) {
            listener(payload);
        }
    }

    clear(): void {
        this.listeners = {};
    }
}
