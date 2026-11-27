import { action, computed, makeObservable, observable, runInAction } from 'mobx';
import type { TPassageDto } from '@story/protocol';
import { type TVisualizerApi } from '../api';
import { displayText } from '../domain/passageText';
import type { EntityStore } from '../stores/EntityStore';
import type { TPassageEntry, TPassageSource } from './aiMentions';
import type { StoryEvents } from '../core/events/StoryEvents';
import { Subscriptions } from '../core/events/Subscriptions';

export type TChapterPassages = {
    readonly passages: readonly TPassageDto[];
};

export type TPassageIndex = TPassageSource & {
    attachChapter: (chapter: TChapterPassages) => () => void;
};

type TPassageIndexOptions = {
    api: TVisualizerApi;
    events?: StoryEvents;
    entities?: Pick<EntityStore, 'project'>;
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
    private generation = 0;

    private readonly api: TVisualizerApi;
    private readonly entities?: Pick<EntityStore, 'project'>;
    private readonly subscriptions: Subscriptions;

    constructor({ api, events, entities }: TPassageIndexOptions) {
        this.api = api;
        this.entities = entities;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [
                events.subscribe('passage', () => this.invalidate()),
                events.subscribe('chapter', () => this.invalidate()),
                events.onWrite(() => this.invalidate()),
            ],
            resync: () => this.invalidate(),
        });
        makeObservable<PassageIndex, 'attached' | 'cache' | 'invalidate'>(this, {
            fetching: observable,
            attached: observable.ref,
            cache: observable.ref,
            inChapter: computed,
            passages: computed,
            loading: computed,
            attachChapter: action,
            invalidate: action,
        });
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
        const generation = this.generation;
        runInAction(() => (this.fetching = true));
        try {
            const project = this.entities?.project ?? (await this.api.getProject());
            const lists = await Promise.all(
                project.chapters.map((c) => this.api.listChapterPassages(c.id).catch(() => null))
            );
            const entries = lists.flatMap((list) => list?.passages.map(toEntry) ?? []);
            runInAction(() => {
                this.cache = entries;
                this.stale = generation !== this.generation;
            });
        } catch (e) {
            console.error('[ai] could not list the passages', e);
        } finally {
            runInAction(() => (this.fetching = false));
        }
    }

    private invalidate = () => {
        this.generation++;
        this.stale = true;
    };
}
