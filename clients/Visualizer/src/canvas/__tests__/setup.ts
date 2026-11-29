// jsdom has no 2D canvas; this stub lets tests exercise the draw path
export type TDrawCall = { name: string; args: unknown[] };

type TStub = { context: object; calls: TDrawCall[] };

const createStub = (canvas: HTMLCanvasElement): TStub => {
    const calls: TDrawCall[] = [];
    const props: Record<string | symbol, unknown> = { canvas, __calls: calls, lineWidth: 1, font: '10px sans-serif' };
    const context = new Proxy(props, {
        get(target, key) {
            if (key in target) return target[key];
            if (key === 'measureText') {
                return (text: string) => ({ width: String(text).length * 7 });
            }
            if (key === 'getLineDash') return () => [];
            if (typeof key === 'symbol' || key === 'then') return undefined;
            return (...args: unknown[]) => {
                calls.push({ name: key, args });
            };
        },
        set(target, key, value) {
            target[key] = value;
            return true;
        },
    });
    return { context, calls };
};

const stubs = new WeakMap<HTMLCanvasElement, TStub>();

const stubOf = (canvas: HTMLCanvasElement): TStub => {
    const known = stubs.get(canvas);
    if (known) return known;
    const stub = createStub(canvas);
    stubs.set(canvas, stub);
    return stub;
};

Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: function getContext(this: HTMLCanvasElement, type: string) {
        return type === '2d' ? stubOf(this).context : null;
    },
});

export const drawCalls = (canvas: HTMLCanvasElement): TDrawCall[] => stubOf(canvas).calls;
