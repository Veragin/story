import { capitalize } from '@story/shared';
import { observer } from 'mobx-react-lite';
import type { TDataTypeDto } from '@story/protocol';
import { AppDialog } from '../../components/dialog/AppDialog';
import { DialogButtons } from '../../components/dialog/DialogButtons';
import {
    StructureContext,
    typeContextOf,
} from '../../domain/structure/structureContext';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { DataTypeSection } from '../StructureEditor/DataTypeSection';
import type { ChapterInfoEditorStore } from './ChapterInfoEditorStore';

type TProps = {
    store: ChapterInfoEditorStore;
    structure: StructureModule;
    onClose: () => void;
};

export const DataTypeDialog = observer(
    ({ store, structure, onClose }: TProps) => {
        const setDataType = (
            dataType: TDataTypeDto,
            renames: Record<string, string>
        ) => store.setDataType(dataType, renames, typeContextOf(structure));

        return (
            <StructureContext.Provider value={structure}>
                <AppDialog
                    title={_('Data type')}
                    size="md"
                    onClose={onClose}
                    actions={
                        <DialogButtons
                            closeOnly
                            onClose={onClose}
                            closeLabel={_('Done')}
                        />
                    }
                >
                    {store.draft && store.chapter && (
                        <DataTypeSection
                            value={store.draft.dataType}
                            onChange={setDataType}
                            newName={`T${capitalize(store.chapterId)}ChapterData`}
                            file={store.chapter.file}
                            diagnostics={store.diagnosticsFor('dataType')}
                            disabled={store.resource.saving}
                            dataField="dataType"
                        />
                    )}
                </AppDialog>
            </StructureContext.Provider>
        );
    }
);
