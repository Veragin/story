import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deepEqual } from '@story/shared';
import { ApiError } from '../../http/ApiError';
import { SelectedResourceLoader, type TSelection } from '../SelectedResourceLoader';

type TDoc = { scope: string; id: string; version: string; title: string };

const doc = (scope: string, id: string, version = 'v1', title = 'Title'): TDoc => ({ scope, id, version, title });

const notFound = () => new ApiError(404, { error: 'not_found' });

type TPending = { selection: TSelection; resolve: (value: TDoc) => void; reject: (e: unknown) => void };

const create = () => {
    const pending: TPending[] = [];
    const fetch = vi.fn(
        (selection: TSelection) =>
            new Promise<TDoc>((resolve, reject) => {
                pending.push({ selection, resolve, reject });
            })
    );
    const onGone = vi.fn();
    const loader = new SelectedResourceLoader<TDoc, string>({
        fetch,
        toDraft: (base) => base.title,
        sameDraft: deepEqual,
        parseCurrent: () => null,
        write: () => Promise.resolve({ status: 'error', message: 'unused' }),
        onGone,
    });
    const answer = (index: number, value: TDoc | Error) => {
        const call = pending[index];
        if (value instanceof Error) call.reject(value);
        else call.resolve(value);
    };
    return { loader, fetch, pending, answer, onGone };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SelectedResourceLoader', () => {
    beforeEach(() => sessionStorage.clear());

    it('loads a selection, going from loading to ready', async () => {
        const { loader, answer } = create();
        expect(loader.status).toBe('idle');
        const selected = loader.select({ scope: 'a', id: 'x' });
        expect(loader.status).toBe('loading');
        expect(loader.selectedId).toBe('x');
        answer(0, doc('a', 'x'));
        await selected;
        expect(loader.status).toBe('ready');
        expect(loader.resource.draft).toBe('Title');
    });

    it('does not reload the same selection', async () => {
        const { loader, fetch, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;
        await loader.select({ scope: 'a', id: 'x' });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('marks a missing selection as not found', async () => {
        const { loader, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, notFound());
        await selected;
        expect(loader.notFound).toBe(true);
        expect(loader.status).toBe('not-found');
        expect(loader.loading).toBe(false);
    });

    it('shows other load failures as the load error', async () => {
        const { loader, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, new Error('offline'));
        await selected;
        expect(loader.status).toBe('error');
        expect(loader.resource.loadError).toContain('offline');
    });

    it('drops an answer that arrives after the selection changed', async () => {
        const { loader, answer } = create();
        const first = loader.select({ scope: 'a', id: 'x' });
        const second = loader.select({ scope: 'a', id: 'y' });
        answer(1, doc('a', 'y', 'v1', 'Y'));
        await second;
        answer(0, doc('a', 'x', 'v1', 'X'));
        await first;
        expect(loader.resource.draft).toBe('Y');
        expect(loader.status).toBe('ready');
    });

    it('clears the form when the selection is cleared', async () => {
        const { loader, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;
        await loader.select(null);
        expect(loader.selection).toBeNull();
        expect(loader.resource.base).toBeNull();
        expect(loader.status).toBe('idle');
    });

    it('refreshes the selection in place on a change event of it or its scope', async () => {
        const { loader, fetch, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;

        loader.onChange({ kind: 'entity', id: 'a/y', version: 'v2' });
        loader.onChange({ kind: 'entity', id: 'b/x', version: 'v2' });
        expect(fetch).toHaveBeenCalledTimes(1);

        loader.onChange({ kind: 'entity', id: 'a/x', version: 'v2' });
        answer(1, doc('a', 'x', 'v2', 'Theirs'));
        await settle();
        expect(loader.resource.draft).toBe('Theirs');

        loader.onChange({ kind: 'entity', id: 'a', version: 'v2' });
        loader.onChange({ kind: 'entity', id: 'a/*', version: 'v2' });
        expect(fetch).toHaveBeenCalledTimes(4);
    });

    it('keeps unsaved input on a refresh and shows the stale conflict', async () => {
        const { loader, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;
        loader.resource.edit('Mine');

        const refreshed = loader.refresh();
        answer(1, doc('a', 'x', 'v2', 'Theirs'));
        await refreshed;
        expect(loader.resource.draft).toBe('Mine');
        expect(loader.resource.stale?.current?.title).toBe('Theirs');
    });

    it('turns a selection deleted on the server into not found', async () => {
        const { loader, answer, onGone } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;

        const refreshed = loader.refresh();
        answer(1, notFound());
        await refreshed;
        expect(loader.notFound).toBe(true);
        expect(onGone).toHaveBeenCalledTimes(1);
    });

    it('ignores a refresh answered after the selection changed', async () => {
        const { loader, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;

        const refreshed = loader.refresh();
        const next = loader.select({ scope: 'a', id: 'y' });
        answer(2, doc('a', 'y', 'v1', 'Y'));
        await next;
        answer(1, notFound());
        await refreshed;
        expect(loader.notFound).toBe(false);
        expect(loader.resource.draft).toBe('Y');
    });

    it('forgets a deselected selection without loading', async () => {
        const { loader, fetch, answer } = create();
        const selected = loader.select({ scope: 'a', id: 'x' });
        answer(0, doc('a', 'x'));
        await selected;
        expect(loader.isSelected('a', 'x')).toBe(true);
        loader.deselect();
        expect(loader.selectedId).toBeNull();
        await loader.refresh();
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
