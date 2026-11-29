import type { TChangeEvent } from '@story/protocol';
import { describe, expect, it, vi } from 'vitest';
import { StoryEvents } from '../StoryEvents';
import { Subscriptions } from '../Subscriptions';

const CHANGE: TChangeEvent = { kind: 'entity', id: 'characters/thomas', op: 'updated', version: 'v2' };

const setup = () => {
    const events = new StoryEvents({ createEventSource: null });
    const onEntity = vi.fn();
    const resync = vi.fn();
    const held = vi.fn();
    const onStart = vi.fn();
    const subscriptions = new Subscriptions({
        events,
        subscribe: (e) => [e.subscribe('entity', onEntity)],
        resync,
        acquire: () => [held],
        onStart,
    });
    return { events, onEntity, resync, held, onStart, subscriptions };
};

describe('Subscriptions', () => {
    it('subscribes and runs onStart once for nested starts', () => {
        const { events, onEntity, onStart, subscriptions } = setup();
        const first = subscriptions.start();
        const second = subscriptions.start();
        expect(onStart).toHaveBeenCalledTimes(1);
        expect(subscriptions.active).toBe(true);

        events.dispatch(CHANGE);
        expect(onEntity).toHaveBeenCalledTimes(1);

        first();
        second();
    });

    it('releases only when the last holder releases', () => {
        const { events, onEntity, held, subscriptions } = setup();
        const first = subscriptions.start();
        const second = subscriptions.start();

        first();
        events.dispatch(CHANGE);
        expect(onEntity).toHaveBeenCalledTimes(1);
        expect(held).not.toHaveBeenCalled();

        second();
        events.dispatch(CHANGE);
        expect(onEntity).toHaveBeenCalledTimes(1);
        expect(held).toHaveBeenCalledTimes(1);
        expect(subscriptions.active).toBe(false);
    });

    it('ignores a repeated release', () => {
        const { held, subscriptions } = setup();
        const first = subscriptions.start();
        const second = subscriptions.start();
        first();
        first();
        expect(subscriptions.active).toBe(true);
        expect(held).not.toHaveBeenCalled();
        second();
        expect(held).toHaveBeenCalledTimes(1);
    });

    it('calls resync while started, and not after the release', () => {
        const { events, resync, subscriptions } = setup();
        const release = subscriptions.start();
        events.storyChanged();
        expect(resync).toHaveBeenCalledTimes(1);

        release();
        events.storyChanged();
        expect(resync).toHaveBeenCalledTimes(1);
    });

    it('subscribes again after a full release', () => {
        const { events, onEntity, onStart, subscriptions } = setup();
        subscriptions.start()();
        const release = subscriptions.start();
        expect(onStart).toHaveBeenCalledTimes(2);
        events.dispatch(CHANGE);
        expect(onEntity).toHaveBeenCalledTimes(1);
        release();
    });

    it('still acquires and starts without events', () => {
        const held = vi.fn();
        const onStart = vi.fn();
        const subscribe = vi.fn(() => []);
        const subscriptions = new Subscriptions({ subscribe, acquire: () => [held], onStart });
        subscriptions.start()();
        expect(subscribe).not.toHaveBeenCalled();
        expect(onStart).toHaveBeenCalledTimes(1);
        expect(held).toHaveBeenCalledTimes(1);
    });
});
