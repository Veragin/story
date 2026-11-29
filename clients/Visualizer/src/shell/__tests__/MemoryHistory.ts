import type { IRouteHistory } from '../routeHistory';

type TEntry = { hash: string; index: number | null };

// steps like a browser: `go` and the user's Back/Forward land later and then notify
export class MemoryHistory implements IRouteHistory {
    entries: TEntry[];
    position = 0;
    private readonly listeners = new Set<() => void>();

    constructor(hash = '') {
        this.entries = [{ hash, index: null }];
    }

    get hash() {
        return this.entries[this.position].hash;
    }

    get index() {
        return this.entries[this.position].index;
    }

    get hashes() {
        return this.entries.map((entry) => entry.hash);
    }

    push(hash: string, index: number) {
        this.entries.splice(this.position + 1);
        this.entries.push({ hash, index });
        this.position++;
    }

    replace(hash: string, index: number) {
        this.entries[this.position] = { hash, index };
    }

    go(delta: number) {
        setTimeout(() => this.traverse(delta), 0);
    }

    back() {
        this.go(-1);
    }

    forward() {
        this.go(1);
    }

    // the user types a new address: an entry the router did not create
    type(hash: string) {
        this.entries.splice(this.position + 1);
        this.entries.push({ hash, index: null });
        this.position++;
        this.notify();
    }

    listen(onChange: () => void) {
        this.listeners.add(onChange);
        return () => {
            this.listeners.delete(onChange);
        };
    }

    private traverse(delta: number) {
        const target = Math.min(Math.max(this.position + delta, 0), this.entries.length - 1);
        if (target === this.position) return;
        this.position = target;
        this.notify();
    }

    // a browser sends `popstate` and then `hashchange` for one step
    private notify() {
        [...this.listeners].forEach((listener) => listener());
        [...this.listeners].forEach((listener) => listener());
    }
}
