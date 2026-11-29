import '@story/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../core/http/ApiError';
import { aiErrorMessage } from '../aiErrors';

describe('aiErrorMessage', () => {
    it('uses the friendly AI text', () => {
        expect(aiErrorMessage(new ApiError(402, { error: 'ai_no_credits' }))).toBe('The story has no AI credits left.');
        expect(aiErrorMessage(new ApiError(409, { error: 'ai_image_busy' }))).toMatch(/already being generated/);
    });

    it('falls back to the generic text for other errors', () => {
        expect(aiErrorMessage(new ApiError(409, { error: 'exists', message: 'Taken' }))).toBe('exists: Taken');
        expect(aiErrorMessage(new Error('boom'))).toBe('boom');
    });
});
