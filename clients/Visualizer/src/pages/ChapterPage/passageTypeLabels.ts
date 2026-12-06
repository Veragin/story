import type { TPassageType } from '@story/shared';

export const PASSAGE_TYPE_LABELS: Record<TPassageType, () => string> = {
    start: () => _('start — entry point of the chapter'),
    screen: () => _('screen — text with links'),
    linear: () => _('linear — description, then next'),
    redirect: () => _('redirect — automatic, by condition'),
    finish: () => _('finish — leave to another chapter'),
};
