import { Button, DialogContentText } from '@mui/material';
import { AppDialog } from '../components/dialog/AppDialog';

export type TLeaveChoice = 'save' | 'discard' | 'stay';

type TProps = {
    label: string;
    onAnswer: (choice: TLeaveChoice) => void;
};

export const LeaveDialog = ({ label, onAnswer }: TProps) => (
    <AppDialog
        title={_('%s has unsaved changes', label)}
        size="xs"
        onClose={() => onAnswer('stay')}
        actions={
            <>
                <Button
                    color="inherit"
                    onClick={() => onAnswer('stay')}
                    data-action="stay"
                >
                    {_('Stay')}
                </Button>
                <Button
                    color="error"
                    onClick={() => onAnswer('discard')}
                    data-action="discard"
                >
                    {_('Discard')}
                </Button>
                <Button
                    variant="contained"
                    onClick={() => onAnswer('save')}
                    data-action="save"
                    autoFocus
                >
                    {_('Save')}
                </Button>
            </>
        }
    >
        <DialogContentText>
            {_('Save the changes before leaving, or discard them?')}
        </DialogContentText>
    </AppDialog>
);
