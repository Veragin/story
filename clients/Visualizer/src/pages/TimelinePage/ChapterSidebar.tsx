import { observer } from 'mobx-react-lite';
import CloseIcon from '@mui/icons-material/Close';
import CodeIcon from '@mui/icons-material/Code';
import DeleteIcon from '@mui/icons-material/Delete';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
import { openSourceEditor } from '../../features/SourceEditorDialog/openSourceEditor';
import { ErrorAlert } from '../../components/feedback/ErrorAlert';
import { SaveControls } from '../../features/resourceEditor/SaveControls';
import { Sidebar } from '../../components/layout/Sidebar';
import { SidebarHeading } from '../../components/layout/SidebarHeading';
import { SidebarMeta } from '../../components/layout/SidebarMeta';
import { SideDrawer } from '../../components/layout/SideDrawer';
import { SidebarToolbar } from '../../components/layout/SidebarToolbar';
import { useEffect, useMemo } from 'react';
import { isCode } from '@story/protocol';
import { useModules } from '../../app/useModules';
import { saveSideDrawerWidth, savedSideDrawerWidth } from '../../shell';
import { ChapterInfoAlerts } from '../../features/ChapterInfoForm/ChapterInfoAlerts';
import { ChapterInfoEditorForm } from '../../features/ChapterInfoForm/ChapterInfoEditorForm';
import { useChapterInfoEditor } from '../../features/ChapterInfoForm/useChapterInfoEditor';
import type { TChildChapterActions } from '../../features/ChapterInfoForm/ChildChapters/childChapterTypes';
import type { TimelineStore } from './TimelineStore';
import { ChapterParents } from './ChapterParents';

type TProps = {
    store: TimelineStore;
    chapterId: string;
};

export const ChapterSidebar = observer(({ store, chapterId }: TProps) => {
    const { structure } = useModules();
    useEffect(() => structure.start(), [structure]);
    const editor = useChapterInfoEditor(chapterId);
    const title = store.chapterTitle(chapterId);
    const childActions = useMemo<TChildChapterActions>(
        () => ({
            open: (id) => store.uiState.select({ kind: 'chapter', id }),
            create: async ({ chapterId: id, title: childTitle }) => {
                const location = store.chapters.get(chapterId)?.location;
                const created = await store.createChapter(
                    {
                        chapterId: id,
                        title: childTitle,
                        location:
                            location === undefined || isCode(location)
                                ? (store.project?.locations[0]?.id ?? '')
                                : location,
                        start: store.chapterRange(chapterId)?.end ?? 0,
                    },
                    { select: false }
                );
                return created.chapterId;
            },
        }),
        [store, chapterId]
    );

    return (
        <SideDrawer
            initialWidth={savedSideDrawerWidth()}
            onWidthChange={saveSideDrawerWidth}
        >
            <Sidebar
                label={_('Chapter %s', title)}
                data-testid="chapter-sidebar"
            >
                <SidebarToolbar
                    start={
                        <>
                            <TooltipIconButton
                                title={_('Delete chapter')}
                                icon={DeleteIcon}
                                tone="error"
                                disabled={editor.resource.saving}
                                onClick={() => void store.deleteSelected()}
                                data-action="delete"
                            />
                            <TooltipIconButton
                                title={_('Open passages')}
                                icon={OpenInNewIcon}
                                tone="inherit"
                                onClick={() => store.openChapter(chapterId)}
                                data-action="open"
                            />
                            <TooltipIconButton
                                title={_('Edit chapter source')}
                                icon={CodeIcon}
                                tone="inherit"
                                onClick={() =>
                                    openSourceEditor('chapter', chapterId)
                                }
                                data-action="edit-source"
                            />
                        </>
                    }
                    end={
                        <>
                            <SaveControls store={editor.resource} />
                            <TooltipIconButton
                                title={_('Close')}
                                icon={CloseIcon}
                                tone="inherit"
                                onClick={() => store.uiState.select(null)}
                                data-action="close"
                            />
                        </>
                    }
                />
                <SidebarHeading title={title} badge={_('chapter')} />
                <SidebarMeta values={[chapterId]} />
                <ChapterInfoAlerts store={editor} />
                <ErrorAlert
                    error={
                        editor.resource.loadError ?? editor.resource.saveError
                    }
                />
                <ChapterInfoEditorForm
                    store={editor}
                    structure={structure}
                    parents={
                        <ChapterParents store={store} chapterId={chapterId} />
                    }
                    childActions={childActions}
                />
            </Sidebar>
        </SideDrawer>
    );
});
