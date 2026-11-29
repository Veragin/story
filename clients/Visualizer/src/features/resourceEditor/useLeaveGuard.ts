import { useEffect } from 'react';
import { leaveGuard, type TRoute } from '../../shell';
import type { IEditorSource } from './editorSource';

type TLeaveGuardOptions = {
    label: string;
    keeps?: (route: TRoute) => boolean;
};

export const useLeaveGuard = (source: IEditorSource, { label, keeps }: TLeaveGuardOptions) => {
    useEffect(
        () =>
            leaveGuard.register({
                label,
                isDirty: () => source.dirty,
                save: () => source.save(),
                discard: () => source.discard(),
                keeps,
            }),
        [source, label, keeps]
    );
};
