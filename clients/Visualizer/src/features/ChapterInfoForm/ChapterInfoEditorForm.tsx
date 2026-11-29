import type { ReactNode } from 'react';
import { observer } from 'mobx-react-lite';
import { LoadingState } from '../../components/feedback/LoadingState';
import { StructureContext } from '../../domain/structure/structureContext';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { ChapterInfoForm } from './ChapterInfoForm';
import type { ChapterInfoEditorStore } from './ChapterInfoEditorStore';

type TProps = {
    store: ChapterInfoEditorStore;
    structure: StructureModule;
    parents?: ReactNode;
};

export const ChapterInfoEditorForm = observer(
    ({ store, structure, parents }: TProps) => {
        if (!store.draft || !store.chapter) {
            return store.resource.status === 'error' ? null : <LoadingState />;
        }
        return (
            <StructureContext.Provider value={structure}>
                <ChapterInfoForm
                    chapterId={store.chapterId}
                    file={store.chapter.file}
                    value={store.draft}
                    onChange={store.setDraft}
                    diagnostics={store.diagnosticsFor}
                    disabled={store.resource.saving}
                    parents={parents}
                />
            </StructureContext.Provider>
        );
    }
);
