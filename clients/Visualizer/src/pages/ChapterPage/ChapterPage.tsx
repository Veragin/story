import { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import { ButtonBase, styled, Tooltip } from '@mui/material';
import { spacingCss } from '@story/ui';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useModules } from '../../app/useModules';
import { AddButton } from '../../components/buttons/AddButton';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
import { SideDrawer } from '../../components/layout/SideDrawer';
import { SaveStatus } from '../../components/feedback/SaveStatus';
import { ErrorAlert } from '../../components/feedback/ErrorAlert';
import { openSourceEditor } from '../../features/SourceEditorDialog/openSourceEditor';
import {
    ControlBar,
    PageContainer,
    router,
    saveSideDrawerWidth,
    savedSideDrawerWidth,
    storeUi,
    useKey,
    usePageStore,
} from '../../shell';
import { ChapterGraphStore } from './ChapterGraphStore';
import { openChapterInfoDialog, openAddPassage } from './chapterDialogs';
import { PassageEditor } from './PassageEditor/PassageEditor';
import { ChapterGraphCanvas } from './canvas/ChapterGraphCanvas';
import { ChapterOverview } from './ChapterOverview';

type TProps = {
    chapterId: string;
};

export const ChapterPage = observer(({ chapterId }: TProps) => {
    const modules = useModules();
    const { ai } = modules;
    const store = usePageStore(
        () => new ChapterGraphStore({ chapterId, modules, ui: storeUi })
    );

    useEffect(() => ai.passages.attachChapter(store), [ai, store]);

    useKey('Delete', () => {
        if (!store.selectedId) return false;
        void store.actions.confirmDeletePassage();
        return true;
    });
    useKey('Enter', () => {
        if (!store.selectedId) return false;
        store.openEditor(store.selectedId);
        return true;
    });

    const editSource = (passageId?: string) => {
        const { owner, id } = store.sourceTarget(passageId);
        openSourceEditor(owner, id);
    };

    return (
        <PageContainer>
            <ControlBar>
                <TooltipIconButton
                    title={_('Timeline')}
                    onClick={() => router.navigate({ page: 'timeline' })}
                    icon={ArrowBackIcon}
                    tone="inherit"
                />
                <Tooltip
                    title={_('Edit chapter info (%s)', chapterId)}
                    describeChild
                >
                    <STitle onClick={() => openChapterInfoDialog(chapterId)}>
                        {store.chapterTitle}
                    </STitle>
                </Tooltip>
                <SaveStatus
                    status={store.saveStatus}
                    error={store.saveError}
                    labels={{
                        saving: _('Saving layout…'),
                        saved: _('Layout saved'),
                        error: _('Layout not saved'),
                    }}
                />
                <AddButton
                    label={_('Add passage')}
                    onClick={() => void openAddPassage(store)}
                />
            </ControlBar>

            <SContent>
                {store.status === 'error' ? (
                    <SErrorAlert
                        error={_(
                            'Could not load chapter %s: %s',
                            chapterId,
                            store.loadError ?? ''
                        )}
                    />
                ) : (
                    <>
                        <ChapterGraphCanvas store={store} ai={ai} />
                        <SideDrawer
                            initialWidth={savedSideDrawerWidth()}
                            onWidthChange={saveSideDrawerWidth}
                        >
                            {store.editor ? (
                                <PassageEditor
                                    key={store.editor.passageId}
                                    store={store.editor}
                                    passageOptions={store.passages.map((p) => ({
                                        id: p.passageId,
                                    }))}
                                    passageCreator={store.actions.passageCreator(
                                        store.editor.base.characterId
                                    )}
                                    onOpenPassage={(id) => {
                                        store.select(id);
                                        store.openEditor(id);
                                    }}
                                    parents={store.parentsOf(
                                        store.editor.passageId
                                    )}
                                    finishOptions={store.finishOptions}
                                    itemOptions={(
                                        store.project?.items ?? []
                                    ).map((i) => ({
                                        id: i.id,
                                        label: i.name,
                                    }))}
                                    ai={ai}
                                    onClose={() => store.closeEditor()}
                                    onDelete={() =>
                                        void store.actions.confirmDeletePassage(
                                            store.editor?.passageId
                                        )
                                    }
                                    onEditSource={() =>
                                        editSource(store.editor?.passageId)
                                    }
                                />
                            ) : (
                                <ChapterOverview
                                    store={store}
                                    onEditInfo={() =>
                                        openChapterInfoDialog(chapterId)
                                    }
                                />
                            )}
                        </SideDrawer>
                    </>
                )}
            </SContent>
        </PageContainer>
    );
});

const STitle = styled(ButtonBase)`
    font-size: ${({ theme }) => theme.typography.body2.fontSize};
    display: block;
    margin-right: ${spacingCss(1)};
    padding: ${spacingCss(0.5)};
    border-radius: ${({ theme }) => theme.shape.borderRadius}px;
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
        background: ${({ theme }) => theme.palette.action.hover};
    }
`;

const SContent = styled('div')`
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
`;

const SErrorAlert = styled(ErrorAlert)`
    margin: ${spacingCss(2)};
`;
