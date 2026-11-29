import '@story/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deepEqual } from '@story/shared';
import type { TWriteResult } from '../../../utils/writeFailure';
import { DraftResource, type TDraftResourceOptions } from '../DraftResource';
import { readDraft } from '../draftStorage';

type TDoc = { id: string; version: string; title: string; body: string };
type TDraft = { title: string; body: string };

const KEY = 'doc:a';

const doc = (version: string, patch: Partial<TDraft> = {}): TDoc => ({
    id: 'a',
    version,
    title: 'Title',
    body: 'Body',
    ...patch,
});

const isDoc = (value: unknown): value is TDoc =>
    typeof value === 'object' && value !== null && 'version' in value && 'title' in value;

const toDraft = ({ title, body }: TDoc): TDraft => ({ title, body });

type TWrite = (base: TDoc, draft: TDraft, version: string) => Promise<TWriteResult<TDoc>>;

const saved =
    (version: string): TWrite =>
    (_base, draft) =>
        Promise.resolve({ status: 'ok', value: { ...doc(version), ...draft } });

const create = (options: Partial<TDraftResourceOptions<TDoc, TDraft>> = {}) => {
    const write = vi.fn<TWrite>(saved('v2'));
    const resource = new DraftResource<TDoc, TDraft>({
        toDraft,
        sameDraft: deepEqual,
        parseCurrent: (current) => (isDoc(current) ? current : null),
        write,
        persistKey: KEY,
        ...options,
    });
    return { resource, write };
};

const editTitle = (resource: DraftResource<TDoc, TDraft>, title: string) => {
    const { draft } = resource;
    if (!draft) throw new Error('Not loaded');
    resource.edit({ ...draft, title });
};

describe('DraftResource', () => {
    beforeEach(() => sessionStorage.clear());
    afterEach(() => vi.useRealTimers());

    describe('loading and saving', () => {
        it('tracks the status from idle over loading to ready or error', () => {
            const { resource } = create();
            expect(resource.status).toBe('idle');
            resource.startLoading();
            expect(resource.status).toBe('loading');
            resource.showLoadError('down');
            expect(resource.status).toBe('error');
            expect(resource.loadError).toBe('down');
            resource.load(doc('v1'));
            expect(resource.status).toBe('ready');
            expect(resource.loadError).toBeNull();
            resource.reset();
            expect(resource.status).toBe('idle');
        });

        it('saves the draft against the base version and takes the saved base', async () => {
            const { resource, write } = create();
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            expect(resource.dirty).toBe(true);
            expect(await resource.save()).toBe(true);
            expect(write).toHaveBeenCalledWith(doc('v1'), { title: 'Mine', body: 'Body' }, 'v1');
            expect(resource.base).toMatchObject({ version: 'v2', title: 'Mine' });
            expect(resource.dirty).toBe(false);
        });

        it('puts a failed write into saveError and keeps the draft', async () => {
            const { resource, write } = create();
            write.mockResolvedValueOnce({ status: 'error', message: 'disk full' });
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            expect(await resource.save()).toBe(false);
            expect(resource.saveError).toBe('disk full');
            expect(resource.loadError).toBeNull();
            expect(resource.draft?.title).toBe('Mine');
        });

        it('drops a write answered after the selection changed', async () => {
            const { resource, write } = create({ persistKey: undefined });
            let answer: (result: TWriteResult<TDoc>) => void = () => undefined;
            write.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            const saving = resource.save();
            resource.reset();
            resource.load(doc('v7', { title: 'Other' }));
            answer({ status: 'error', message: 'late' });
            expect(await saving).toBe(false);
            expect(resource.saveError).toBeNull();
            expect(resource.base?.version).toBe('v7');
        });
    });

    describe('conflicts', () => {
        it('shows a stale save as stale, then reloads theirs', async () => {
            const { resource, write } = create();
            write.mockResolvedValueOnce({ status: 'stale', current: doc('v2', { title: 'Theirs' }) });
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            expect(await resource.save()).toBe(false);
            expect(resource.stale?.current?.title).toBe('Theirs');
            resource.reload();
            expect(resource.stale).toBeNull();
            expect(resource.draft).toEqual({ title: 'Theirs', body: 'Body' });
            expect(resource.dirty).toBe(false);
        });

        it('keeps mine on top of theirs, taking theirs for the fields I did not touch', async () => {
            const { resource, write } = create();
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            resource.external(doc('v2', { body: 'Their body' }));
            expect(resource.stale?.current?.version).toBe('v2');
            expect(await resource.keepMine()).toBe(true);
            expect(write).toHaveBeenLastCalledWith(
                doc('v2', { body: 'Their body' }),
                { title: 'Mine', body: 'Their body' },
                'v2'
            );
            expect(resource.stale).toBeNull();
        });

        it('follows an external change silently while clean', () => {
            const { resource } = create();
            resource.load(doc('v1'));
            resource.external(doc('v2', { title: 'Theirs' }));
            expect(resource.stale).toBeNull();
            expect(resource.draft?.title).toBe('Theirs');
        });

        it('marks a deleted resource stale even while clean, and offers re-creating only with recreate', async () => {
            const recreate = vi.fn(() => Promise.resolve<TWriteResult<TDoc>>({ status: 'ok', value: doc('v9') }));
            const { resource } = create();
            resource.load(doc('v1'));
            resource.markDeleted();
            expect(resource.stale).toEqual({ current: null });
            expect(resource.canRecreate).toBe(false);
            expect(await resource.keepMine()).toBe(false);

            const withRecreate = create({ recreate }).resource;
            withRecreate.load(doc('v1'));
            withRecreate.markDeleted();
            expect(withRecreate.canRecreate).toBe(true);
            expect(await withRecreate.keepMine()).toBe(true);
            expect(withRecreate.base?.version).toBe('v9');
        });

        it('calls onGone when a deleted resource is reloaded', () => {
            const onGone = vi.fn();
            const { resource } = create({ onGone });
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            resource.external(null);
            expect(resource.stale).toEqual({ current: null });
            resource.reload();
            expect(onGone).toHaveBeenCalledOnce();
            expect(resource.base).toBeNull();
            expect(readDraft(KEY)).toBeNull();
        });
    });

    describe('session-storage draft', () => {
        it('stores the draft with its base version and clears it when the draft is back at the base', () => {
            const { resource } = create();
            resource.load(doc('v1'));
            expect(readDraft(KEY)).toBeNull();
            editTitle(resource, 'Mine');
            expect(readDraft(KEY)).toEqual({
                baseVersion: 'v1',
                base: { title: 'Title', body: 'Body' },
                draft: { title: 'Mine', body: 'Body' },
            });
            editTitle(resource, 'Title');
            expect(readDraft(KEY)).toBeNull();
        });

        it('throttles the writes', () => {
            vi.useFakeTimers();
            const { resource } = create();
            resource.load(doc('v1'));
            editTitle(resource, 'M');
            editTitle(resource, 'Mi');
            editTitle(resource, 'Mine');
            expect(readDraft<TDraft>(KEY)?.draft.title).toBe('M');
            vi.runOnlyPendingTimers();
            expect(readDraft<TDraft>(KEY)?.draft.title).toBe('Mine');
        });

        it('clears the draft on a successful save and keeps it on a failed one', async () => {
            const { resource, write } = create();
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            write.mockResolvedValueOnce({ status: 'invalid', diagnostics: [] });
            expect(await resource.save()).toBe(false);
            expect(readDraft(KEY)).not.toBeNull();
            write.mockResolvedValueOnce({ status: 'stale', current: doc('v2', { title: 'Theirs' }) });
            expect(await resource.save()).toBe(false);
            expect(readDraft(KEY)).not.toBeNull();
            expect(await resource.keepMine()).toBe(true);
            expect(readDraft(KEY)).toBeNull();
        });

        it('clears the draft on discard and on reload', () => {
            const { resource } = create();
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            resource.discard();
            expect(readDraft(KEY)).toBeNull();
            expect(resource.dirty).toBe(false);

            editTitle(resource, 'Mine');
            resource.external(doc('v2', { title: 'Theirs' }));
            resource.reload();
            expect(readDraft(KEY)).toBeNull();
        });

        it('keeps a pending write for the old selection when the resource moves on', () => {
            vi.useFakeTimers();
            const { resource } = create({ persistKey: (base) => `doc:${base.id}` });
            resource.load(doc('v1'));
            editTitle(resource, 'M');
            editTitle(resource, 'Mine');
            resource.reset();
            expect(readDraft<TDraft>('doc:a')?.draft.title).toBe('Mine');
        });

        it('writes nothing without a persistKey', () => {
            const { resource } = create({ persistKey: undefined });
            resource.load(doc('v1'));
            editTitle(resource, 'Mine');
            expect(sessionStorage.length).toBe(0);
        });

        it('stores only what storedDraft keeps', () => {
            const { resource } = create({ storedDraft: (draft) => ({ ...draft, body: 'Body' }) });
            resource.load(doc('v1'));
            const { draft } = resource;
            if (!draft) throw new Error('Not loaded');
            resource.edit({ ...draft, body: 'secret' });
            expect(readDraft(KEY)).toBeNull();
            resource.edit({ title: 'Mine', body: 'secret' });
            expect(readDraft(KEY)).toMatchObject({ draft: { title: 'Mine', body: 'Body' } });
        });
    });

    describe('restoring a stored draft', () => {
        const leaveDraft = (title: string, base = doc('v1'), body?: string) => {
            const { resource } = create();
            resource.load(base);
            const { draft } = resource;
            if (!draft) throw new Error('Not loaded');
            resource.edit({ title, body: body ?? draft.body });
        };

        it('restores a draft of the same version as it is', () => {
            leaveDraft('Mine');
            const { resource } = create();
            resource.load(doc('v1'));
            expect(resource.draft).toEqual({ title: 'Mine', body: 'Body' });
            expect(resource.dirty).toBe(true);
            expect(resource.restored).toBe(false);
            expect(resource.stale).toBeNull();
        });

        it('rebases a draft when the version moved and no field changed on both sides', async () => {
            leaveDraft('Mine');
            const { resource, write } = create();
            resource.load(doc('v2', { body: 'Their body' }));
            expect(resource.draft).toEqual({ title: 'Mine', body: 'Their body' });
            expect(resource.restored).toBe(true);
            expect(resource.stale).toBeNull();
            expect(readDraft(KEY)).toMatchObject({ baseVersion: 'v2', draft: { title: 'Mine', body: 'Their body' } });

            expect(await resource.save()).toBe(true);
            expect(write).toHaveBeenCalledWith(expect.objectContaining({ version: 'v2' }), resource.draft, 'v2');
            expect(resource.restored).toBe(false);
        });

        it('discards a rebased draft from the restored notice', () => {
            leaveDraft('Mine');
            const { resource } = create();
            resource.load(doc('v2', { body: 'Their body' }));
            resource.discard();
            expect(resource.restored).toBe(false);
            expect(resource.draft).toEqual({ title: 'Title', body: 'Their body' });
            expect(readDraft(KEY)).toBeNull();
        });

        it('shows the conflict when a field changed on both sides, and never resolves it on its own', () => {
            leaveDraft('Mine', doc('v1'), 'My body');
            const theirs = doc('v2', { title: 'Theirs' });
            const { resource } = create();
            resource.load(theirs);
            expect(resource.draft).toEqual({ title: 'Mine', body: 'My body' });
            expect(resource.stale).toEqual({ current: theirs });
            expect(resource.restored).toBe(false);
            expect(resource.dirty).toBe(true);

            const again = create().resource;
            again.load(theirs);
            expect(again.stale).toEqual({ current: theirs });
            expect(again.draft).toEqual({ title: 'Mine', body: 'My body' });
        });

        it('keeps mine from a restored conflict, and reloads theirs from it', async () => {
            leaveDraft('Mine');
            const theirs = doc('v2', { title: 'Theirs', body: 'Their body' });
            const { resource, write } = create();
            resource.load(theirs);
            expect(await resource.keepMine()).toBe(true);
            expect(write).toHaveBeenLastCalledWith(theirs, { title: 'Mine', body: 'Their body' }, 'v2');

            leaveDraft('Mine');
            const other = create().resource;
            other.load(theirs);
            other.reload();
            expect(other.draft).toEqual({ title: 'Theirs', body: 'Their body' });
            expect(readDraft(KEY)).toBeNull();
        });

        it('drops a draft that reviveDraft rejects, and fits the ones it accepts', () => {
            leaveDraft('Mine');
            const rejecting = create({ reviveDraft: () => null }).resource;
            rejecting.load(doc('v1'));
            expect(rejecting.dirty).toBe(false);
            expect(readDraft(KEY)).toBeNull();

            leaveDraft('Mine');
            const fitting = create({
                reviveDraft: (stored) => ({ ...stored, title: stored.title.toUpperCase() }),
            }).resource;
            fitting.load(doc('v1'));
            expect(fitting.draft?.title).toBe('MINE');
        });

        it('does not restore over an explicit draft', () => {
            leaveDraft('Mine');
            const { resource } = create();
            resource.load(doc('v1'), { title: 'Given', body: 'Body' });
            expect(resource.draft?.title).toBe('Given');
        });
    });
});
