import { Body, Controller } from '@nestjs/common';
import type {
    TGitBranchDto,
    TGitCommitResultDto,
    TGitDto,
    TGitFileDto,
    TGitFileResultDto,
    TGitPullResultDto,
    TGitStatusDto,
} from '@story/protocol';
import { ProtocolRoute } from '../common/ProtocolRoute';
import { RouteParams, type THandlerParams } from '../common/RouteParams';
import type { TServerContext } from '../storyContext/serverContext';
import { StoryCtx } from '../storyContext/StoryCtx';
import { GitService } from './GitService';

@Controller()
export class GitController {
    constructor(private readonly git: GitService) {}

    @ProtocolRoute('getGit')
    getGit(@StoryCtx() ctx: TServerContext): Promise<TGitDto> {
        return this.git.getGit(ctx);
    }

    @ProtocolRoute('updateGitConfig')
    updateGitConfig(@StoryCtx() ctx: TServerContext, @Body() body: unknown): Promise<TGitDto> {
        return this.git.updateConfig(ctx, body);
    }

    @ProtocolRoute('setupGit')
    setupGit(@StoryCtx() ctx: TServerContext, @Body() body: unknown): Promise<TGitDto> {
        return this.git.setup(ctx, body);
    }

    @ProtocolRoute('deleteGitConfig')
    deleteGitConfig(@StoryCtx() ctx: TServerContext, @Body() body: unknown): Promise<void> {
        return this.git.deleteConfig(ctx, body);
    }

    @ProtocolRoute('gitFetch')
    gitFetch(@StoryCtx() ctx: TServerContext): Promise<TGitStatusDto> {
        return this.git.fetch(ctx);
    }

    @ProtocolRoute('gitCommit')
    gitCommit(@StoryCtx() ctx: TServerContext, @Body() body: unknown): Promise<TGitCommitResultDto> {
        return this.git.commit(ctx, body);
    }

    @ProtocolRoute('gitPush')
    gitPush(@StoryCtx() ctx: TServerContext): Promise<TGitStatusDto> {
        return this.git.push(ctx);
    }

    @ProtocolRoute('gitForcePush')
    gitForcePush(@StoryCtx() ctx: TServerContext): Promise<TGitStatusDto> {
        return this.git.push(ctx, { force: true });
    }

    @ProtocolRoute('gitPull')
    gitPull(@StoryCtx() ctx: TServerContext): Promise<TGitPullResultDto> {
        return this.git.pull(ctx);
    }

    @ProtocolRoute('gitCheckout')
    gitCheckout(@StoryCtx() ctx: TServerContext, @Body() body: unknown): Promise<TGitStatusDto> {
        return this.git.checkout(ctx, body);
    }

    @ProtocolRoute('gitDiscard')
    gitDiscard(@StoryCtx() ctx: TServerContext): Promise<TGitStatusDto> {
        return this.git.discard(ctx);
    }

    @ProtocolRoute('getGitFile')
    getGitFile(
        @StoryCtx() ctx: TServerContext,
        @RouteParams() { path }: THandlerParams<'getGitFile'>
    ): Promise<TGitFileDto> {
        return this.git.file(ctx, path);
    }

    @ProtocolRoute('updateGitFile')
    updateGitFile(
        @StoryCtx() ctx: TServerContext,
        @RouteParams() { path }: THandlerParams<'updateGitFile'>,
        @Body() body: unknown
    ): Promise<TGitFileResultDto> {
        return this.git.updateFile(ctx, path, body);
    }

    @ProtocolRoute('getGitBranches')
    getGitBranches(@StoryCtx() ctx: TServerContext): Promise<TGitBranchDto[]> {
        return this.git.branches(ctx);
    }

    @ProtocolRoute('deleteGitBranch')
    deleteGitBranch(@StoryCtx() ctx: TServerContext, @Body() body: unknown): Promise<TGitStatusDto> {
        return this.git.deleteBranch(ctx, body);
    }
}
