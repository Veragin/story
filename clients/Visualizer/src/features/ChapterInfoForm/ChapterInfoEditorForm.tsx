import type { ReactNode } from 'react';
import { observer } from 'mobx-react-lite';
import { LoadingState } from '../../components/feedback/LoadingState';
import { StructureContext } from '../../domain/structure/structureContext';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { ChapterInfoForm } from './ChapterInfoForm';
import { openDataTypeDialog } from './openDataTypeDialog';
import type { ChapterInfoEditorStore } from './ChapterInfoEditorStore';
import type {
    TChildChapterActions,
    TNewChapter,
} from './ChildChapters/childChapterTypes';

type TProps = {
    store: ChapterInfoEditorStore;
    structure: StructureModule;
    parents?: ReactNode;
    childActions?: TChildChapterActions;
};

export const ChapterInfoEditorForm = observer(
    ({ store, structure, parents, childActions }: TProps) => {
        if (!store.draft || !store.chapter) {
            return store.resource.status === 'error' ? null : <LoadingState />;
        }
        const create = childActions?.create;
        const createChild = create
            ? async (chapter: TNewChapter) => {
                  await store.addCreatedChild(await create(chapter));
              }
            : undefined;
        return (
            <StructureContext.Provider value={structure}>
                <ChapterInfoForm
                    chapterId={store.chapterId}
                    value={store.draft}
                    onChange={store.setDraft}
                    diagnostics={store.diagnosticsFor}
                    disabled={store.resource.saving}
                    parents={parents}
                    onOpenChapter={childActions?.open}
                    onCreateChapter={createChild}
                    onEditDataType={() => openDataTypeDialog(store, structure)}
                />
            </StructureContext.Provider>
        );
    }
);
