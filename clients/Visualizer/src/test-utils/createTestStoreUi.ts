import { vi } from 'vitest';
import type { TStoreUi } from '../shell/storeUi';

export const createTestStoreUi = (): TStoreUi => ({
    confirm: vi.fn<TStoreUi['confirm']>(() => Promise.resolve(true)),
    alert: vi.fn<TStoreUi['alert']>(() => Promise.resolve()),
    notify: vi.fn<TStoreUi['notify']>(),
    showReferences: vi.fn<TStoreUi['showReferences']>(),
});
