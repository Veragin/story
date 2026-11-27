import { ReactNode, useState } from 'react';
import { TimeManager } from '@story/shared';
import { visualizerStoreContext, type TVisualizerStore } from './timeManager';
import type { TModules } from './modules';
import { ModulesContext } from './useModules';

type TProps = {
    modules: TModules;
    children: ReactNode;
};

export const AppProviders = ({ modules, children }: TProps) => {
    const [store] = useState<TVisualizerStore>(() => ({
        timeManager: new TimeManager(),
    }));
    return (
        <ModulesContext.Provider value={modules}>
            <visualizerStoreContext.Provider value={store}>
                {children}
            </visualizerStoreContext.Provider>
        </ModulesContext.Provider>
    );
};
