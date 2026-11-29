import type { ReactNode } from 'react';
import { observer } from 'mobx-react-lite';
import { ConflictAlert } from './ConflictAlert';
import type { IConflictSource } from './editorSource';

type TProps = {
    source: IConflictSource;
    what?: string;
    action?: ReactNode;
};

export const StaleAlert = observer(({ source, what, action }: TProps) => {
    const { stale } = source;
    if (!stale) return null;
    const deleted = stale.current === null;
    return (
        <ConflictAlert
            deleted={deleted}
            what={what}
            onReload={() => source.reload()}
            onKeepMine={
                deleted && !source.canRecreate
                    ? undefined
                    : () => source.keepMine()
            }
            disabled={source.saving}
            action={action}
        />
    );
});
