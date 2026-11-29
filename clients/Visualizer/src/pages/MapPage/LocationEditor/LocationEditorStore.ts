import { makeAutoObservable } from 'mobx';
import type { TLocationDto } from '@story/protocol';
import { deepEqual } from '@story/shared';
import { writeResult } from '../../../core/http/writeResult';
import { DraftResource } from '../../../core/DraftResource/DraftResource';
import { isLocationDto } from '../../../domain/dtoGuards';
import { locationPatch, toLocationDraft, type TLocationDraft, type TLocationPatch } from './draft';

type TSaveLocation = (patch: TLocationPatch, version: string) => Promise<TLocationDto>;

export class LocationEditorStore {
    readonly resource: DraftResource<TLocationDto, TLocationDraft>;
    private readonly location: TLocationDto;

    constructor(location: TLocationDto, saveLocation: TSaveLocation) {
        this.location = location;
        this.resource = new DraftResource<TLocationDto, TLocationDraft>({
            toDraft: toLocationDraft,
            sameDraft: deepEqual,
            parseCurrent: (current) => (isLocationDto(current) ? current : null),
            write: (base, draft, version) => writeResult(() => saveLocation(locationPatch(base, draft), version)),
            persistKey: `location:${location.id}`,
        });
        this.resource.load(location);
        makeAutoObservable<LocationEditorStore, 'location'>(
            this,
            { resource: false, location: false },
            { autoBind: true }
        );
    }

    get draft(): TLocationDraft {
        return this.resource.draft ?? toLocationDraft(this.location);
    }

    setDraft(change: Partial<TLocationDraft>) {
        this.resource.edit({ ...this.draft, ...change });
        this.resource.dismissSaveError();
    }

    save(): Promise<boolean> {
        if (!this.resource.dirty) return Promise.resolve(true);
        return this.resource.save();
    }

    // live refresh: follow the file silently while there is no input, otherwise ask
    onExternal(location: TLocationDto) {
        if (!this.resource.saving) this.resource.external(location);
    }
}
