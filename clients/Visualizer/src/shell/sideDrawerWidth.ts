import { getUiState, setUiState } from '../core/uiState';

const WIDTH_KEY = 'sideDrawerWidth';

export const savedSideDrawerWidth = (): number | undefined => {
    const saved = getUiState<unknown>(WIDTH_KEY, undefined);
    return typeof saved === 'number' ? saved : undefined;
};

export const saveSideDrawerWidth = (width: number) => setUiState(WIDTH_KEY, width);
