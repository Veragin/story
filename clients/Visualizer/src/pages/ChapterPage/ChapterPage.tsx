import { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { ButtonBase, styled, Tooltip } from '@mui/material';
import { spacingCss } from '@story/ui';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import { api as defaultApi, storyEvents, type TVisualizerApi } from '../../api';
import type { AiStore } from '../../ai/AiStore';
import { aiStore } from '../../context';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
import { SideDrawer } from '../../components/layout/SideDrawer';
import { SaveStatus } from '../../components/feedback/SaveStatus';
import { ErrorAlert } from '../../components/feedback/ErrorAlert';
import { openSourceEditor } from '../../features/SourceEditorDialog/openSourceEditor';
import { ControlBar, PageContainer, router, useKey } from '../../shell';
import { ChapterGraphStore } from './ChapterGraphStore';
import {
    confirmDeletePassage,
    linkedPassageCreator,
    openChapterInfoDialog,
    openAddPassage,
} from './chapterDialogs';
import { PassageEditor } from './PassageEditor/PassageEditor';
import { ChapterGraphCanvas } from './canvas/ChapterGraphCanvas';
import { ChapterOverview } from './ChapterOverview';
import type { StoryEvents } from '../../core/events/StoryEvents';

type TProps = {
    chapterId: string;
    api?: TVisualizerApi;
    events?: StoryEvents;
    ai?: Pick<AiStore, 'passages' | 'suggest' | 'insertMention'>;
};

export const ChapterPage = observer(
    ({
        chapterId,
        api = defaultApi,
        events = storyEvents,
        ai = aiStore,
    }: TProps) => {
        const [store] = useState(
            () => new ChapterGraphStore({ chapterId, api, events })
        );

        useEffect(() => {
            store.start();
            void store.load();
            return () => void store.destroy();
        }, [store]);

        useEffect(() => ai.passages.attachChapter(store), [ai, store]);

        useKey('Delete', () => {
            if (!store.selectedId) return false;
            void confirmDeletePassage(store);
            return true;
        });
        useKey('Enter', () => {
            if (!store.selectedId) return false;
            store.openEditor(store.selectedId);
            return true;
        });

        const editSource = (passageId?: string) => {
            const { owner, id } = store.sourceTarget(passageId);
            openSourceEditor(owner, id, api, events);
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
                        <STitle
                            onClick={() =>
                                openChapterInfoDialog(chapterId, api)
                            }
                        >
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
                    <TooltipIconButton
                        title={_('Add passage')}
                        onClick={() => openAddPassage(store)}
                        icon={NoteAddIcon}
                        tone="inherit"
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
                            <SideDrawer>
                                {store.editor ? (
                                    <PassageEditor
                                        key={store.editor.passageId}
                                        store={store.editor}
                                        api={store.api}
                                        passageOptions={store.passages.map(
                                            (p) => ({ id: p.passageId })
                                        )}
                                        passageCreator={linkedPassageCreator(
                                            store,
                                            store.editor.base.characterId
                                        )}
                                        finishOptions={store.finishOptions}
                                        itemOptions={(
                                            store.project?.items ?? []
                                        ).map((i) => ({
                                            id: i.id,
                                            label: i.name,
                                        }))}
                                        onClose={() => store.closeEditor()}
                                        onDelete={() =>
                                            void confirmDeletePassage(
                                                store,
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
                                        events={events}
                                        onEditInfo={() =>
                                            openChapterInfoDialog(
                                                chapterId,
                                                api
                                            )
                                        }
                                    />
                                )}
                            </SideDrawer>
                        </>
                    )}
                </SContent>
            </PageContainer>
        );
    }
);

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
