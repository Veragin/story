import type { TRectBadge, TRectProps } from '../../../canvas';
import type { TGhostNode, TGraphEdge, TGraphNode } from './buildGraph';

export type TGraphShapeData =
    | { kind: 'passage'; node: TGraphNode }
    | { kind: 'ghost'; ghost: TGhostNode }
    | { kind: 'edge'; edge: TGraphEdge };

export const GRAPH_BACKGROUND = '#0d1117';
export const SELECTION_HIGHLIGHT = { color: '#ffd166', width: 3 };

const REDIRECT_COLOR = '#b388ff';
const MISSING_COLOR = '#ef5350';

const NOT_READY_BADGE: TRectBadge = { color: '#ff9800', radius: 4, inset: 6 };

const TYPE_FILL: Record<TGraphNode['type'], string> = {
    start: '#1f4d3a',
    screen: '#1d3557',
    linear: '#1f4d3a',
    redirect: '#35224f',
    finish: '#5a1f1f',
};

const TYPE_BORDER: Record<TGraphNode['type'], string> = {
    start: '#66bb6a',
    screen: '#78909c',
    linear: '#78909c',
    redirect: REDIRECT_COLOR,
    finish: '#e53935',
};

const EDGE_COLOR: Record<TGraphEdge['kinds'][number], string> = {
    link: '#9fb3c8',
    redirect: REDIRECT_COLOR,
    next: '#80cbc4',
};

export const PASSAGE_BOX_PROPS = {
    cornerRadius: 6,
    draggable: true,
    cursor: 'pointer',
    hoverStyle: { fill: '#2b4a73' },
    labelStyle: { fontSize: 13, color: '#f1f1f1' },
} satisfies Partial<TRectProps>;

export const GHOST_BOX_PROPS = {
    cornerRadius: 4,
    fill: GRAPH_BACKGROUND,
    selectable: false,
    labelStyle: { fontSize: 11, color: '#bbb' },
} satisfies Partial<TRectProps>;

export const passageStyle = (node: TGraphNode) => ({
    label: `${node.title}${node.selfLoop ? '  ↻' : ''}`,
    fill: TYPE_FILL[node.type],
    stroke: { color: TYPE_BORDER[node.type], width: 2, screenWidth: true },
    badge: node.isReady ? undefined : NOT_READY_BADGE,
    data: { kind: 'passage' as const, node },
});

export const ghostStyle = (ghost: TGhostNode) => ({
    label: `${ghost.resolved ? '↗ ' : '✕ '}${ghost.passageId || '?'}`,
    stroke: {
        color: ghost.resolved ? '#80cbc4' : MISSING_COLOR,
        width: 1.5,
        dash: [5, 4],
        screenWidth: true,
    },
    data: { kind: 'ghost' as const, ghost },
});

export const edgeStyle = (edge: TGraphEdge) => ({
    stroke: {
        color: edge.resolved ? EDGE_COLOR[edge.kinds[0]] : MISSING_COLOR,
        width: 2,
        screenWidth: true,
        dash: edge.conditional ? [6, 4] : undefined,
    },
    label: edge.count > 1 ? `×${edge.count}` : undefined,
    data: { kind: 'edge' as const, edge },
});
