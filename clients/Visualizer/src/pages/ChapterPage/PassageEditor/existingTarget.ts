import { isCode, type TMaybeCode } from '@story/protocol';
import type { TOption } from '../../../utils/option';

export const existingTarget = (
    target: TMaybeCode<string> | undefined,
    passageOptions: readonly TOption[]
): string | undefined =>
    target === undefined || isCode(target) || !passageOptions.some((p) => p.id === target) ? undefined : target;
