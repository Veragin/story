import type { TApiErrorBody, TApiErrorCode } from '@story/protocol';
import { ApiError } from '../../core/http/ApiError';
import { errorBodyMessage, errorMessage } from '../../core/http/errorMessage';

type TGitErrorCode = Extract<TApiErrorCode, `git_${string}`>;

const withDetail = (text: string, body: TApiErrorBody) => (body.message ? `${text} (${body.message})` : text);

const GIT_MESSAGES: Record<TGitErrorCode, (body: TApiErrorBody) => string> = {
    git_unavailable: () => _('Git is not available on this server.'),
    git_not_configured: () => _('Git is not set up for this story yet.'),
    git_dirty: () => _('There are uncommitted changes. Commit them first.'),
    git_conflict: (body) =>
        _(
            'The merge conflicted and was undone, nothing changed. Conflicting files: %s. Continue on a new branch, or resolve the conflict outside the app.',
            (body.files ?? []).join(', ') || '?'
        ),
    git_rejected: () => _('The remote has newer commits. Pull first, then push again.'),
    git_auth: (body) => withDetail(_('The remote refused the access token.'), body),
    git_remote: (body) => withDetail(_('The remote could not be reached.'), body),
    git_nothing_to_commit: () => _('There is nothing to commit.'),
};

const isGitErrorCode = (code: TApiErrorCode): code is TGitErrorCode => code in GIT_MESSAGES;

export const gitBodyMessage = (body: TApiErrorBody, status?: number): string =>
    isGitErrorCode(body.error) ? GIT_MESSAGES[body.error](body) : errorBodyMessage(body, status);

export const gitErrorMessage = (e: unknown): string =>
    e instanceof ApiError && isGitErrorCode(e.code) ? GIT_MESSAGES[e.code](e.body) : errorMessage(e);
