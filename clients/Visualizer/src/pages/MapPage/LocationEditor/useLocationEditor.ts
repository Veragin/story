import { useEffect, useState } from 'react';
import type { TLocationDto } from '@story/protocol';
import type { MapPageStore } from '../MapPageStore';
import { useLeaveGuard } from '../../../features/resourceEditor/useLeaveGuard';
import { LocationEditorStore } from './LocationEditorStore';

export const useLocationEditor = (store: MapPageStore, location: TLocationDto) => {
    const [editor] = useState(
        () => new LocationEditorStore(location, (patch, version) => store.locations.save(location.id, patch, version))
    );
    useEffect(() => editor.onExternal(location), [editor, location]);
    useLeaveGuard(editor.resource, { label: store.locations.name(location.id) });
    return editor;
};
