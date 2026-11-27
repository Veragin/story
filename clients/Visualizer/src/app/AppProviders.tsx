import { ReactNode, useState } from 'react';
import { TimeManager } from '@story/shared';
import { visualizerStoreContext, type TVisualizerStore } from '../context';

type TProps = {
    children: ReactNode;
};

export const AppProviders = ({ children }: TProps) => {
    const [store] = useState<TVisualizerStore>(() => ({
        timeManager: new TimeManager(),
    }));
    return (
        <visualizerStoreContext.Provider value={store}>
            {children}
        </visualizerStoreContext.Provider>
    );
};
