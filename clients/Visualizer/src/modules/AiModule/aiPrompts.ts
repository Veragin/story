export const IMPLEMENT_FROM_DESCRIPTION_COMMAND = '/implement-from-description';

export const implementFromDescriptionCommand = (passageId: string): string =>
    `${IMPLEMENT_FROM_DESCRIPTION_COMMAND} ${passageId}`;
