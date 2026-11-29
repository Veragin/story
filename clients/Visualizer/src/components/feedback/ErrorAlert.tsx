import { Alert, Button, styled } from '@mui/material';

type TProps = {
    error?: string | null;
    onClose?: () => void;
    onRetry?: () => void;
    className?: string;
};

export const ErrorAlert = ({ error, onClose, onRetry, className }: TProps) =>
    error ? (
        <SAlert
            severity="error"
            onClose={onClose}
            action={
                onRetry && (
                    <Button color="inherit" size="small" onClick={onRetry}>
                        {_('Retry')}
                    </Button>
                )
            }
            className={className}
        >
            {error}
        </SAlert>
    ) : null;

const SAlert = styled(Alert)`
    white-space: pre-wrap;
`;
