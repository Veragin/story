import { isCode, type TMaybeCode, type TPassageDto } from '@story/protocol';
import { getUiState, removeUiState, setUiState } from '../../../core/uiState';

export type TEditorMode = 'draft' | 'full';

const modeKey = (passageId: string) => `passageEditorMode:${passageId}`;

const isEditorMode = (value: unknown): value is TEditorMode => value === 'draft' || value === 'full';

const hasText = (value: TMaybeCode<string> | undefined): boolean =>
    value !== undefined && (isCode(value) || value.trim() !== '');

const hasContent = (passage: TPassageDto): boolean => {
    switch (passage.type) {
        case 'screen':
            return isCode(passage.body) || passage.body.some((item) => hasText(item.text));
        case 'linear':
            return hasText(passage.body);
        case 'redirect':
            return isCode(passage.body) || passage.body.length > 0;
        case 'start':
            return hasText(passage.description);
        case 'finish':
            return true;
    }
};

export const initialMode = (passage: TPassageDto): TEditorMode => (hasContent(passage) ? 'full' : 'draft');

export const savedEditorMode = (passage: TPassageDto): TEditorMode => {
    const saved = getUiState<unknown>(modeKey(passage.passageId), null);
    return isEditorMode(saved) ? saved : initialMode(passage);
};

export const saveEditorMode = (passageId: string, mode: TEditorMode) => setUiState(modeKey(passageId), mode);

export const clearEditorMode = (passageId: string) => removeUiState(modeKey(passageId));
