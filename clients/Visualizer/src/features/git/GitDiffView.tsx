import { useMemo } from 'react';
import { Alert, alpha, styled, type Theme } from '@mui/material';
import { parseDiff, type TDiffLineKind } from './gitDiff';

type TProps = {
    diff: string;
};

export const GitDiffView = ({ diff }: TProps) => {
    const lines = useMemo(() => parseDiff(diff), [diff]);
    if (lines.length === 0) {
        return (
            <Alert severity="info">
                {_('No difference from the last commit.')}
            </Alert>
        );
    }
    return (
        <SDiff data-git-diff>
            {lines.map((line, i) => (
                <SLine key={i} data-line={line.kind} $kind={line.kind}>
                    {line.text || ' '}
                </SLine>
            ))}
        </SDiff>
    );
};

const SDiff = styled('pre')`
    flex: 1;
    min-height: 0;
    margin: 0;
    overflow: auto;
    font-family: monospace;
    font-size: ${({ theme }) => theme.typography.small.fontSize};
    border: 1px solid ${({ theme }) => theme.palette.divider};
    border-radius: ${({ theme }) => theme.shape.borderRadius}px;
`;

const lineBackground = (theme: Theme, kind: TDiffLineKind): string => {
    if (kind === 'added') return alpha(theme.palette.success.main, 0.18);
    if (kind === 'removed') return alpha(theme.palette.error.main, 0.18);
    if (kind === 'hunk') return theme.palette.action.hover;
    return 'transparent';
};

const SLine = styled('div', {
    shouldForwardProp: (prop) => prop !== '$kind',
})<{ $kind: TDiffLineKind }>`
    padding: 0 ${({ theme }) => theme.spacing(1)};
    white-space: pre-wrap;
    word-break: break-all;
    color: ${({ theme, $kind }) =>
        $kind === 'meta' || $kind === 'hunk'
            ? theme.palette.text.secondary
            : theme.palette.text.primary};
    background: ${({ theme, $kind }) => lineBackground(theme, $kind)};
`;
