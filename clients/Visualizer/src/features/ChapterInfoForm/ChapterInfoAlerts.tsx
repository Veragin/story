import { observer } from 'mobx-react-lite';
import { DiagnosticsList } from '../resourceEditor/DiagnosticsList';
import { RestoredAlert } from '../resourceEditor/RestoredAlert';
import { StaleAlert } from '../resourceEditor/StaleAlert';
import type { ChapterInfoEditorStore } from './ChapterInfoEditorStore';

type TProps = {
    store: ChapterInfoEditorStore;
};

export const ChapterInfoAlerts = observer(({ store }: TProps) => (
    <>
        <StaleAlert source={store.resource} what={_('chapter')} />
        <RestoredAlert source={store.resource} />
        <DiagnosticsList diagnostics={store.unmappedDiagnostics} />
    </>
));
