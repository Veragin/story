import { observer } from 'mobx-react-lite';
import { Button } from '@mui/material';
import { StaleAlert } from '../../../features/resourceEditor/StaleAlert';
import { RestoredAlert } from '../../../features/resourceEditor/RestoredAlert';
import { DiagnosticsList } from '../../../features/resourceEditor/DiagnosticsList';
import { ErrorAlert } from '../../../components/feedback/ErrorAlert';
import { DroppedTargetsNotice } from './DroppedTargetsNotice';
import type { PassageEditorStore } from './PassageEditorStore';

type TProps = {
    store: PassageEditorStore;
    onClose: () => void;
};

export const PassageAlerts = observer(({ store, onClose }: TProps) => {
    const { resource, diagnosticIndex } = store;
    return (
        <>
            <StaleAlert
                source={resource}
                what={_('passage')}
                action={
                    resource.stale?.current === null && (
                        <Button color="inherit" size="small" onClick={onClose}>
                            {_('Close')}
                        </Button>
                    )
                }
            />
            <RestoredAlert source={resource} />
            <DroppedTargetsNotice dropped={store.dropped} />
            <ErrorAlert error={resource.saveError} />
            <DiagnosticsList diagnostics={diagnosticIndex.unmapped} />
        </>
    );
});
