import { useEffect, useState } from 'react';

export type TPageStore = { start: () => () => void };

export const usePageStore = <T extends TPageStore>(create: () => T): T => {
    const [store] = useState(create);
    useEffect(() => store.start(), [store]);
    return store;
};
