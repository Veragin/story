import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { click, mount, unmount } from '../../test-utils/dom';
import { usePageStore } from '../usePageStore';

class FakeStore {
    release = vi.fn();
    start = vi.fn(() => this.release);
}

describe('usePageStore', () => {
    afterEach(unmount);

    it('keeps one store per mount, starts it once and releases it on unmount', () => {
        const create = vi.fn(() => new FakeStore());
        const seen = new Set<FakeStore>();
        const Probe = () => {
            const [count, setCount] = useState(0);
            seen.add(usePageStore(create));
            return <button onClick={() => setCount(count + 1)}>{count}</button>;
        };
        mount(<Probe />);
        click('button');
        click('button');
        expect(seen.size).toBe(1);
        const [store] = seen;
        expect(store.start).toHaveBeenCalledTimes(1);
        expect(store.release).not.toHaveBeenCalled();
        unmount();
        expect(store.release).toHaveBeenCalledTimes(1);
    });
});
