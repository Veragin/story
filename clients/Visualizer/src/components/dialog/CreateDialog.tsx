import type { ReactNode } from 'react';
import { AppDialog } from './AppDialog';
import { DialogButtons } from './DialogButtons';
import type { TCreateForm } from './useCreateForm';

type TProps = {
    form: TCreateForm;
    title: ReactNode;
    size?: 'xs' | 'sm';
    label?: string;
    busyLabel?: string;
    onClose: () => void;
    children: ReactNode;
};

export const CreateDialog = ({
    form,
    title,
    size,
    label = _('Create'),
    busyLabel = _('Creating…'),
    onClose,
    children,
}: TProps) => (
    <AppDialog
        title={title}
        size={size}
        onClose={onClose}
        onSubmit={form.submit}
        error={form.error}
        actions={
            <DialogButtons
                onClose={onClose}
                label={label}
                busyLabel={busyLabel}
                busy={form.busy}
                disabled={form.disabled}
                submit
            />
        }
    >
        {children}
    </AppDialog>
);
