import '@story/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../core/http/ApiError';
import { createMockContext } from '../../../core/mock/mockContext';
import { AuthModule } from '../AuthModule';
import { createAuthMock } from '../authMock';

const LIST_ITEM = {
    id: 'example',
    name: 'Example',
    author: '',
    description: '',
    mapSize: { width: 1, height: 1 },
    public: false,
    unlocked: false,
};

const create = (onCancel?: () => void) => {
    const { routes } = createAuthMock(createMockContext(), { gitAvailable: true, listItem: () => LIST_ITEM });
    const auth = new AuthModule({ api: routes, storyId: 'example', onCancel });
    return { routes, auth };
};

describe('AuthModule', () => {
    it('opens one prompt for every waiting request, and settles them all on login', async () => {
        const { routes, auth } = create();
        const login = vi
            .spyOn(routes, 'login')
            .mockImplementation((_params, { password }) =>
                password === 'right'
                    ? Promise.resolve(undefined)
                    : Promise.reject(new ApiError(401, { error: 'unauthorized' }))
            );
        const onLogin = vi.fn();
        auth.onLogin(onLogin);
        const a = auth.requireLogin();
        const b = auth.requireLogin();
        expect(auth.prompt).toEqual({ storyName: 'example' });
        await vi.waitFor(() => expect(auth.prompt).toEqual({ storyName: 'Example' }));

        await expect(auth.submit('wrong')).rejects.toMatchObject({ status: 401 });
        expect(auth.prompt).not.toBeNull();
        await auth.submit('right');
        expect(login).toHaveBeenLastCalledWith({ storyId: 'example' }, { password: 'right' });
        await expect(Promise.all([a, b])).resolves.toEqual([undefined, undefined]);
        expect(auth.prompt).toBeNull();
        expect(onLogin).toHaveBeenCalledTimes(1);
    });

    it('rejects the waiting requests with their reason on cancel', async () => {
        const onCancel = vi.fn();
        const { auth } = create(onCancel);
        const reason = new ApiError(401, { error: 'unauthorized' });
        const wait = auth.requireLogin(reason);
        auth.cancel();
        await expect(wait).rejects.toBe(reason);
        expect(onCancel).toHaveBeenCalled();
        expect(auth.prompt).toBeNull();
    });

    it('hands a stream its probe and the login listener', async () => {
        const { auth } = create();
        const probe = vi.fn(() => Promise.resolve());
        const streamAuth = auth.streamAuth(probe);
        const reconnect = vi.fn();
        const off = streamAuth.onLogin?.(reconnect);
        expect(streamAuth.probe).toBe(probe);

        void auth.requireLogin();
        await auth.submit('any');
        expect(reconnect).toHaveBeenCalledTimes(1);
        off?.();
        void auth.requireLogin();
        await auth.submit('any');
        expect(reconnect).toHaveBeenCalledTimes(1);
    });

    it('reads the story access and asks for a password reset of its story', async () => {
        const { routes, auth } = create();
        const reset = vi.spyOn(routes, 'requestPasswordReset');
        expect(await auth.getStoryAccess()).toEqual({ canEdit: true, canPlay: true });
        await auth.requestReset('me@example.com');
        expect(reset).toHaveBeenCalledWith({ storyId: 'example' }, { email: 'me@example.com' });
    });
});
