import { errorMessage } from '../../core/http/errorMessage';
import { router } from '../../shell';
import { askMapSize } from './mapDialogs';
import type { MapPageStore } from './MapPageStore';
import { mapRoute } from './mapRoute';

export const addLocationMap = async (store: MapPageStore, id: string): Promise<boolean> => {
    const size = await askMapSize(store.locations.name(id));
    if (!size) return false;
    try {
        await store.locations.createMap(id, size);
        return true;
    } catch (e) {
        store.setNotice({
            kind: 'error',
            text: _('Could not add the map: %s', errorMessage(e)),
        });
        return false;
    }
};

export const openLocationMap = async (store: MapPageStore, id: string) => {
    let version: string | null | undefined;
    try {
        version = store.locations.maps.has(id) ? store.locations.maps.get(id) : await store.locations.fetchMap(id);
    } catch (e) {
        store.setNotice({ kind: 'error', text: _('Could not open the map: %s', errorMessage(e)) });
        return;
    }
    if (version === null && !(await addLocationMap(store, id))) return;
    router.navigate(mapRoute(id));
};
