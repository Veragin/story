import { modals } from '../../shell/modals';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import type { ChapterInfoEditorStore } from './ChapterInfoEditorStore';
import { DataTypeDialog } from './DataTypeDialog';

export const openDataTypeDialog = (
    store: ChapterInfoEditorStore,
    structure: StructureModule
) =>
    modals.open((close) => (
        <DataTypeDialog store={store} structure={structure} onClose={close} />
    ));
