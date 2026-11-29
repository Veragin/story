import type { TSize } from './types';

export type TRenderLoopOptions = {
    // omitted = transparent, so a scene can sit over another canvas
    background?: string;
    pixelRatio?: number;
    autoResize?: boolean;
};

// runs before the frame renders; `true` asks for another frame
export type TFrameStep = (time: number) => boolean;

export type TFrameRenderer = (ctx: CanvasRenderingContext2D) => void;

export class SceneRenderLoop {
    readonly ctx: CanvasRenderingContext2D | null;
    readonly pixelRatio: number;
    background?: string;

    private frame: number | null = null;
    private dirty = true;
    private destroyed = false;
    private cssSize: TSize = { width: 0, height: 0 };
    private steps: TFrameStep[] = [];
    private resizeObserver: ResizeObserver | null = null;
    private readonly onWindowResize = () => this.resize();

    constructor(
        readonly canvas: HTMLCanvasElement,
        private readonly renderFrame: TFrameRenderer,
        options: TRenderLoopOptions = {}
    ) {
        this.background = options.background;
        this.pixelRatio = options.pixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
        let ctx: CanvasRenderingContext2D | null = null;
        try {
            ctx = canvas.getContext('2d');
        } catch {
            ctx = null; // jsdom without the test stub: logic works, drawing is a no-op
        }
        this.ctx = ctx;
        if (options.autoResize ?? true) {
            if (typeof ResizeObserver !== 'undefined') {
                this.resizeObserver = new ResizeObserver(() => this.resize());
                this.resizeObserver.observe(canvas);
            } else {
                window.addEventListener('resize', this.onWindowResize);
            }
        }
    }

    get size(): TSize {
        return { ...this.cssSize };
    }

    get isDestroyed(): boolean {
        return this.destroyed;
    }

    resize(size?: TSize): void {
        const width = size?.width ?? this.canvas.clientWidth;
        const height = size?.height ?? this.canvas.clientHeight;
        this.cssSize = { width, height };
        const w = Math.round(width * this.pixelRatio);
        const h = Math.round(height * this.pixelRatio);
        if (w > 0 && h > 0 && (this.canvas.width !== w || this.canvas.height !== h)) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        this.invalidate();
    }

    invalidate(): void {
        this.dirty = true;
        this.schedule();
    }

    schedule(): void {
        if (this.destroyed || this.frame !== null) return;
        this.frame = requestAnimationFrame(this.tick);
    }

    addFrameStep(step: TFrameStep): () => void {
        this.steps.push(step);
        return () => {
            this.steps = this.steps.filter((s) => s !== step);
        };
    }

    renderNow(): void {
        this.dirty = false;
        const ctx = this.ctx;
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (this.background) {
            ctx.fillStyle = this.background;
            ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        } else {
            ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        }
        ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
        this.renderFrame(ctx);
    }

    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        window.removeEventListener('resize', this.onWindowResize);
        this.steps = [];
    }

    private tick = (time: number): void => {
        this.frame = null;
        if (this.destroyed) return;
        let again = false;
        for (const step of [...this.steps]) if (step(time)) again = true;
        if (again) this.schedule();
        if (this.dirty) this.renderNow();
    };
}
