import { action, makeAutoObservable, observable, runInAction } from 'mobx';
import type { TPassageDto } from '@story/protocol';
import { displayText } from '../../domain/passageText';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';
import type { ChapterModule } from '../ChapterModule/ChapterModule';
import type { EntitiesModule } from '../EntitiesModule/EntitiesModule';
import type { StoryModule } from '../StoryModule/StoryModule';
import type { TPassageEntry, TPassageSource } from './aiMentions';
import { Latest } from '../../core/Latest';
import { nullOnFailure } from '../../utils/nullOnFailure';

export type TChapterPassages = {
    readonly passages: readonly TPassageDto[];
};

export type TPassageIndex = TPassageSource & {
    attachChapter: (chapter: TChapterPassages) => () => void;
};

type TPassageIndexOptions = {
    story: Pick<StoryModule, 'getProject'>;
    chapters: Pick<ChapterModule, 'listPassages' | 'watch'>;
    events?: StoryEvents;
    entities?: Pick<EntitiesModule, 'project'>;
};

const toEntry = (passage: TPassageDto): TPassageEntry => ({
    id: passage.passageId,
    title: 'title' in passage ? displayText(passage.title, passage.passageId) : passage.passageId,
    chapterId: passage.chapterId,
});

export class PassageIndex implements TPassageIndex {
    fetching = false;

    private attached: TChapterPassages | null = null;
    private cache: TPassageEntry[] | null = null;
    private stale = false;
    private readonly latestFetch = new Latest();

    private readonly story: Pick<StoryModule, 'getProject'>;
    private readonly chapters: Pick<ChapterModule, 'listPassages' | 'watch'>;
    private readonly entities?: Pick<EntitiesModule, 'project'>;
    private readonly subscriptions: Subscriptions;

    constructor({ story, chapters, events, entities }: TPassageIndexOptions) {
        this.story = story;
        this.chapters = chapters;
        this.entities = entities;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.onWrite(() => this.invalidate())],
            resync: () => this.invalidate(),
            acquire: () => [
                chapters.watch('passage', () => this.invalidate()),
                chapters.watch('chapter', () => this.invalidate()),
            ],
        });
        makeAutoObservable<PassageIndex, 'attached' | 'cache' | 'story' | 'chapters' | 'entities' | 'latestFetch'>(
            this,
            {
                story: false,
                chapters: false,
                entities: false,
                latestFetch: false,
                attached: observable.ref,
                cache: observable.ref,
            },
            { autoBind: true }
        );
    }

    get inChapter(): boolean {
        return this.attached !== null;
    }

    get passages(): readonly TPassageEntry[] {
        if (this.attached) return this.attached.passages.map(toEntry);
        return this.cache ?? [];
    }

    get loading(): boolean {
        return !this.inChapter && this.fetching;
    }

    attachChapter = (chapter: TChapterPassages): (() => void) => {
        this.attached = chapter;
        return action(() => {
            if (this.attached === chapter) this.attached = null;
        });
    };

    start = (): (() => void) => this.subscriptions.start();

    load = () => {
        if (this.attached || this.fetching || (this.cache && !this.stale && this.subscriptions.active)) return;
        void this.fetchAll();
    };

    private async fetchAll() {
        const isLatest = this.latestFetch.capture();
        runInAction(() => (this.fetching = true));
        try {
            const project = this.entities?.project ?? (await this.story.getProject());
            const lists = await Promise.all(
                project.chapters.map((c) => nullOnFailure(this.chapters.listPassages(c.id)))
            );
            const entries = lists.flatMap((list) => list?.passages.map(toEntry) ?? []);
            runInAction(() => {
                this.cache = entries;
                this.stale = !isLatest();
            });
        } catch (e) {
            console.error('[ai] could not list the passages', e);
        } finally {
            runInAction(() => (this.fetching = false));
        }
    }

    private invalidate = () => {
        this.latestFetch.invalidate();
        this.stale = true;
    };
}
