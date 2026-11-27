import { makeAutoObservable } from 'mobx';
import type { TPoint } from '@story/shared';
import { EMPTY_VERSION, type TChapterLayoutDto } from '@story/protocol';
import type { ChapterModule } from '../../modules/ChapterModule/ChapterModule';
import { AutoSaver, type TAutoSaveStatus, type TStaleResolution } from '../../core/AutoSaver';
import { LAYOUT_STALE_RETRIES, type IChapterLayoutHost } from './chapterTypes';

type TChapterLayoutSaverOptions = {
    host: IChapterLayoutHost;
    chapters: Pick<ChapterModule, 'saveChapterLayout' | 'staleChapterLayout'>;
    delayMs: number;
};

export class ChapterLayoutSaver {
    private readonly host: IChapterLayoutHost;
    private readonly chapters: TChapterLayoutSaverOptions['chapters'];
    private readonly pendingMoves = new Map<string, TPoint>();
    private readonly saver: AutoSaver;

    constructor({ host, chapters, delayMs }: TChapterLayoutSaverOptions) {
        this.host = host;
        this.chapters = chapters;
        this.saver = new AutoSaver({
            delayMs,
            maxStaleRetries: LAYOUT_STALE_RETRIES,
            save: () => this.save(),
            onStale: (e) => this.rebase(e),
        });
        makeAutoObservable<ChapterLayoutSaver, 'host' | 'chapters' | 'pendingMoves' | 'saver'>(
            this,
            { host: false, chapters: false, pendingMoves: false, saver: false },
            { autoBind: true }
        );
    }

    get status(): TAutoSaveStatus {
        return this.saver.status;
    }

    get error(): string | null {
        return this.saver.error;
    }

    move(passageId: string, point: TPoint) {
        this.pendingMoves.set(passageId, point);
        this.saver.markDirty();
    }

    withPendingMoves(layout: TChapterLayoutDto): TChapterLayoutDto {
        return { ...layout, passages: { ...layout.passages, ...Object.fromEntries(this.pendingMoves) } };
    }

    flush(): Promise<void> {
        return this.saver.flush();
    }

    private async save(): Promise<void> {
        const moves = new Map(this.pendingMoves);
        this.pendingMoves.clear();
        const { chapterId, layout } = this.host;
        const known = new Set(this.host.passages.map((p) => p.passageId));
        // keep everything while passages are not loaded yet
        const passages = Object.fromEntries(
            Object.entries({ ...layout?.passages, ...Object.fromEntries(moves) }).filter(
                ([id]) => known.size === 0 || known.has(id)
            )
        );
        try {
            const saved = await this.chapters.saveChapterLayout(chapterId, {
                version: layout?.version ?? EMPTY_VERSION,
                passages,
            });
            this.host.applyLayout(saved);
        } catch (e) {
            // newer moves win
            for (const [id, p] of moves) if (!this.pendingMoves.has(id)) this.pendingMoves.set(id, p);
            throw e;
        }
    }

    private rebase(e: unknown): TStaleResolution | null {
        const stale = this.chapters.staleChapterLayout(e);
        if (!stale) return null;
        const { chapterId } = this.host;
        this.host.applyLayout(stale.current ?? { chapterId, version: EMPTY_VERSION, passages: {} });
        return 'retry';
    }
}
