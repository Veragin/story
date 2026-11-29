import type { TStoryListItemDto } from '@story/protocol';
import type { TMockContext } from '../../core/mock/mockContext';
import type { TAuthApi } from './authApi';

type TAuthMockOptions = {
    gitAvailable: boolean;
    listItem: () => TStoryListItemDto;
};

export type TAuthMock = { routes: TAuthApi };

export const createAuthMock = (ctx: TMockContext, { gitAvailable, listItem }: TAuthMockOptions): TAuthMock => {
    const routes: TAuthApi = {
        health: () =>
            ctx.reply(() => ({
                ok: true,
                service: '@story/server',
                storiesRoot: '(mock)',
                watching: false,
                database: 'up',
                git: gitAvailable ? 'up' : 'unavailable',
            })),
        listStories: () => ctx.reply(() => [listItem()]),
        login: () => ctx.write('login', () => undefined),
        logout: () => ctx.write('logout', () => undefined),
        requestPasswordReset: () => ctx.write('requestPasswordReset', () => undefined),
        getStoryAccess: () => ctx.reply(() => ({ canEdit: true, canPlay: true })),
    };
    return { routes };
};
