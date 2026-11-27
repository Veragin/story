import { useEffect, useState } from 'react';
import type { ImageModule } from '../../modules/ImageModule/ImageModule';
import type { TStoryImageFile } from '../../modules/ImageModule/imageApi';
import { errorMessage } from '../../core/http/errorMessage';

type TImageFiles = { files: readonly TStoryImageFile[] | null; error: string | null };

const NOT_LOADED: TImageFiles = { files: null, error: null };

export const useImageFiles = (images: Pick<ImageModule, 'listFiles'>, enabled: boolean): TImageFiles => {
    const [state, setState] = useState<TImageFiles>(NOT_LOADED);

    useEffect(() => {
        if (!enabled) return;
        let alive = true;
        setState(NOT_LOADED);
        const load = async () => {
            try {
                const files = await images.listFiles();
                if (alive) setState({ files, error: null });
            } catch (e) {
                if (alive) setState({ files: [], error: errorMessage(e) });
            }
        };
        void load();
        return () => {
            alive = false;
        };
    }, [images, enabled]);

    return state;
};
