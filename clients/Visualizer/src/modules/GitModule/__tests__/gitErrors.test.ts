import '@story/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../core/http/ApiError';
import { gitBodyMessage, gitErrorMessage } from '../gitErrors';

describe('gitBodyMessage', () => {
    it('uses the friendly git text', () => {
        expect(gitBodyMessage({ error: 'git_dirty' })).toMatch(/uncommitted changes/);
    });

    it('adds the detail for git remote errors', () => {
        expect(gitBodyMessage({ error: 'git_remote', message: 'timeout' })).toMatch(/\(timeout\)$/);
    });

    it('falls back to the generic text for other errors', () => {
        expect(gitBodyMessage({ error: 'internal' }, 500)).toBe('internal (500)');
    });
});

describe('gitErrorMessage', () => {
    it('lists the conflicting files', () => {
        expect(gitErrorMessage(new ApiError(409, { error: 'git_conflict', files: ['a.ts', 'b.ts'] }))).toContain(
            'a.ts, b.ts'
        );
    });

    it('formats other errors like errorMessage', () => {
        expect(gitErrorMessage(new ApiError(409, { error: 'exists', message: 'Taken' }))).toBe('exists: Taken');
        expect(gitErrorMessage(new Error('boom'))).toBe('boom');
    });
});
