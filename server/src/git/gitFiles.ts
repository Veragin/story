import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { GIT_LIMITS, type TGitChangeDto, type TGitFileDto } from '@story/protocol';
import { isRegularFileWithin } from '../common/fileStat';
import { HttpError } from '../common/HttpError';
import { version } from '../events/version';
import { readPorcelainStatus } from './gitCommands';
import type { GitRunner } from './GitRunner';

export type TPendingChange = { change: TGitChangeDto; from: string | null };

const DIFF_FLAGS = ['--no-color', '--no-ext-diff', '--no-textconv', '-M'];

const segmentsOf = (filePath: string) => filePath.split('/');

export const pendingChange = async (git: GitRunner, filePath: string): Promise<TPendingChange> => {
    const { changes, renamedFrom } = await readPorcelainStatus(git);
    const change = changes.find((c) => c.path === filePath);
    if (!change) throw HttpError.notFound(`"${filePath}" has no pending change`);
    return { change, from: renamedFrom.get(filePath) ?? null };
};

export const workingFilePath = (git: GitRunner, filePath: string) => path.join(git.cwd, ...segmentsOf(filePath));

// `git diff HEAD` leaves out untracked files
const diffOf = async (git: GitRunner, { change, from }: TPendingChange): Promise<string> => {
    const paths = from === null ? [change.path] : [from, change.path];
    const tracked = await git.text(['diff', 'HEAD', ...DIFF_FLAGS, '--', ...paths.map((p) => `:(literal)${p}`)]);
    if (tracked !== '' || change.kind !== 'added') return tracked;
    const { stdout } = await git.run(['diff', '--no-index', ...DIFF_FLAGS, '--', '/dev/null', change.path], {
        okCodes: [1],
    });
    return stdout;
};

// a symlink could lead out of the story; it is never read nor written here
const readWorkingFile = async (git: GitRunner, filePath: string): Promise<Buffer | null> => {
    if (!(await isRegularFileWithin(git.cwd, segmentsOf(filePath)))) return null;
    return readFile(workingFilePath(git, filePath));
};

const isEditable = (bytes: Buffer) => bytes.byteLength <= GIT_LIMITS.fileMaxBytes && !bytes.includes(0);

export const readGitFile = async (git: GitRunner, pending: TPendingChange): Promise<TGitFileDto> => {
    const bytes = await readWorkingFile(git, pending.change.path);
    return {
        path: pending.change.path,
        diff: await diffOf(git, pending),
        text: bytes && isEditable(bytes) ? bytes.toString('utf8') : null,
        version: version(bytes),
    };
};
