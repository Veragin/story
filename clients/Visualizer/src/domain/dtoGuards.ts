import { type TImageDto, type TLocationDto, type TSourceDto, isImageOwner } from '@story/protocol';
import { isRecord } from '@story/shared';

const isVersioned = (value: unknown): value is Record<string, unknown> & { version: string } =>
    isRecord(value) && typeof value.version === 'string';

export const isSourceDto = (value: unknown): value is TSourceDto =>
    isVersioned(value) && typeof value.file === 'string' && typeof value.text === 'string';

export const isImageDto = (value: unknown): value is TImageDto =>
    isVersioned(value) &&
    typeof value.owner === 'string' &&
    isImageOwner(value.owner) &&
    typeof value.id === 'string' &&
    typeof value.file === 'string' &&
    (value.url === null || typeof value.url === 'string');

export const isLocationDto = (value: unknown): value is TLocationDto =>
    isVersioned(value) && value.kind === 'locations' && typeof value.id === 'string';
