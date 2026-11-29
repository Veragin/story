import {
    isEntityKind,
    isImageOwner,
    type TChapterDto,
    type TChapterLayoutDto,
    type TEntityDto,
    type TImageDto,
    type TLocationDto,
    type TMapDto,
    type TPassageDto,
    type TSourceDto,
    type TTriggerDto,
} from '@story/protocol';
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

export const isEntityDto = (value: unknown): value is TEntityDto =>
    isVersioned(value) && typeof value.kind === 'string' && isEntityKind(value.kind) && typeof value.id === 'string';

export const isLocationDto = (value: unknown): value is TLocationDto =>
    isVersioned(value) && value.kind === 'locations' && typeof value.id === 'string';

export const isChapterDto = (value: unknown): value is TChapterDto =>
    isVersioned(value) && typeof value.chapterId === 'string' && Array.isArray(value.characters);

export const isPassageDto = (value: unknown): value is TPassageDto =>
    isVersioned(value) &&
    typeof value.passageId === 'string' &&
    typeof value.chapterId === 'string' &&
    typeof value.type === 'string';

export const isTriggerDto = (value: unknown): value is TTriggerDto =>
    isVersioned(value) && typeof value.triggerId === 'string' && typeof value.chapterId === 'string';

export const isChapterLayoutDto = (value: unknown): value is TChapterLayoutDto =>
    isVersioned(value) && typeof value.chapterId === 'string' && isRecord(value.passages);

export const isMapDto = (value: unknown): value is TMapDto => isVersioned(value) && typeof value.mapId === 'string';
