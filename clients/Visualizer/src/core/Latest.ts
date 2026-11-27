export type TIsLatest = () => boolean;

export class Latest {
    private generation = 0;

    next(): TIsLatest {
        this.generation++;
        return this.capture();
    }

    capture(): TIsLatest {
        const generation = this.generation;
        return () => generation === this.generation;
    }

    invalidate() {
        this.generation++;
    }
}
