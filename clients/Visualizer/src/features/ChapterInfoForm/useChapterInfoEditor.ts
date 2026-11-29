import { useEffect, useState } from 'react';
import { useModules } from '../../app/useModules';
import { displayText } from '../../domain/passageText';
import { useLeaveGuard } from '../resourceEditor/useLeaveGuard';
import { ChapterInfoEditorStore } from './ChapterInfoEditorStore';

export const useChapterInfoEditor = (chapterId: string) => {
    const modules = useModules();
    const [store] = useState(() => new ChapterInfoEditorStore({ chapterId, modules }));
    useEffect(() => store.start(), [store]);
    useLeaveGuard(store.resource, { label: _('Chapter %s', displayText(store.chapter?.title, chapterId)) });
    return store;
};
