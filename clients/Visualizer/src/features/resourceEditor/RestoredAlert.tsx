import { Alert, Button } from '@mui/material';
import { observer } from 'mobx-react-lite';
import type { IRestoredSource } from './editorSource';

type TProps = {
    source: IRestoredSource;
};

export const RestoredAlert = observer(({ source }: TProps) =>
    source.restored ? (
        <Alert
            severity="info"
            data-notice="restored"
            action={
                <>
                    <Button
                        color="inherit"
                        size="small"
                        onClick={() => source.discard()}
                        disabled={source.saving}
                        data-action="discard-restored"
                    >
                        {_('Discard')}
                    </Button>
                    <Button
                        color="inherit"
                        size="small"
                        onClick={() => source.dismissRestored()}
                    >
                        {_('Keep')}
                    </Button>
                </>
            }
        >
            {_('Restored unsaved changes')}
        </Alert>
    ) : null
);
