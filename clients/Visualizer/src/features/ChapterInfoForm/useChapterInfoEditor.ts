import { useEffect, useState } from 'react';
import { useModules } from '../../app/useModules';
import { ChapterInfoEditorStore } from './ChapterInfoEditorStore';

export const useChapterInfoEditor = (chapterId: string) => {
    const modules = useModules();
    const [store] = useState(() => new ChapterInfoEditorStore({ chapterId, modules }));
    useEffect(() => store.start(), [store]);
    return store;
};
