import { useEffect, useState } from 'react';
import type { TVisualizerApi } from '../../api';
import { ChapterInfoEditorStore } from './ChapterInfoEditorStore';
import type { StoryEvents } from '../../core/events/StoryEvents';

export const useChapterInfoEditor = (chapterId: string, api: TVisualizerApi, events: StoryEvents) => {
    const [store] = useState(() => new ChapterInfoEditorStore(chapterId, api));
    useEffect(() => {
        void store.load();
        return events.subscribe({ kind: 'chapter', id: chapterId }, () => void store.onExternal());
    }, [store, events, chapterId]);
    return store;
};
