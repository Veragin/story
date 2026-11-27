import '@story/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TLocationDto } from '@story/protocol';
import { ApiError } from '../../../core/http/ApiError';
import { LocationEditorStore } from '../LocationEditor/LocationEditorStore';

const location = (version: string, patch: Partial<TLocationDto> = {}): TLocationDto => ({
    kind: 'locations',
    id: 'kingdom',
    version,
    file: 'data/locations/kingdom.location.ts',
    name: 'Kingdom',
    description: 'Big',
    localCharacters: [],
    init: {},
    ...patch,
});

describe('LocationEditorStore', () => {
    beforeEach(() => sessionStorage.clear());

    it('saves only the changed fields against the base version', async () => {
        const save = vi.fn((_patch: object, version: string) =>
            Promise.resolve(location(`${version}+1`, { description: 'Bigger' }))
        );
        const editor = new LocationEditorStore(location('v1'), save);
        editor.setDraft({ description: 'Bigger' });
        expect(await editor.save()).toBe(true);
        expect(save).toHaveBeenCalledWith({ description: 'Bigger' }, 'v1');
        expect(editor.resource.dirty).toBe(false);
    });

    it('shows a stale save as stale and keeps mine on top of the disk', async () => {
        const disk = location('v2', { name: 'Realm' });
        const save = vi
            .fn((_patch: object, version: string) => Promise.resolve(location(`${version}+1`)))
            .mockRejectedValueOnce(new ApiError(409, { error: 'stale', current: disk }));
        const editor = new LocationEditorStore(location('v1'), save);
        editor.setDraft({ description: 'Mine' });
        expect(await editor.save()).toBe(false);
        expect(editor.resource.stale?.current).toEqual(disk);
        expect(await editor.resource.keepMine()).toBe(true);
        expect(save).toHaveBeenLastCalledWith({ description: 'Mine' }, 'v2');
    });

    it('follows the file while clean and keeps an unsaved draft across a reload', () => {
        const save = vi.fn(() => Promise.resolve(location('v9')));
        const editor = new LocationEditorStore(location('v1'), save);
        editor.onExternal(location('v2', { name: 'Realm' }));
        expect(editor.draft.name).toBe('Realm');

        editor.setDraft({ description: 'Mine' });
        const reloaded = new LocationEditorStore(location('v3', { name: 'Empire' }), save);
        expect(reloaded.draft).toMatchObject({ name: 'Empire', description: 'Mine' });
        expect(reloaded.resource.restored).toBe(true);
    });
});
