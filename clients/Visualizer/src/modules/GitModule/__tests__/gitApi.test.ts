import { describe, expect, it, vi } from 'vitest';
import { createRequest } from '../../../core/http/request';
import { createGitApi } from '../gitApi';

describe('gitApi', () => {
    it('reports story writes but not git calls', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response('[]', { status: 200 })));
        const onStoryWrite = vi.fn();
        const request = createRequest({ storyId: 'example', fetch, onStoryWrite });
        const git = createGitApi(request);

        await git.gitPull({});
        expect(fetch).toHaveBeenLastCalledWith(
            '/api/stories/example/git/pull',
            expect.objectContaining({ method: 'POST', headers: { 'content-type': 'application/json' } })
        );
        expect(onStoryWrite).not.toHaveBeenCalled();
        await request('updateChapter', { chapterId: 'village' }, { version: 'v1', title: 'x' });
        expect(onStoryWrite).toHaveBeenCalledTimes(1);
    });

    it('sends the body of a git write', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response('{}', { status: 200 })));
        const git = createGitApi(createRequest({ storyId: 'example', fetch }));

        await git.gitCheckout({}, { branch: 'feature', create: true });
        expect(fetch).toHaveBeenLastCalledWith(
            '/api/stories/example/git/checkout',
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ branch: 'feature', create: true }) })
        );
    });
});
