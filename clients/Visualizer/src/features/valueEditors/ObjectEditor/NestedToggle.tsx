import { Button, styled, Tooltip } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

type TProps = {
    summary: string;
    expanded: boolean;
    forced: boolean;
    onToggle: () => void;
};

export const NestedToggle = ({
    summary,
    expanded,
    forced,
    onToggle,
}: TProps) => (
    <Tooltip
        title={
            forced
                ? _('Has errors: it stays open')
                : expanded
                  ? _('Collapse')
                  : _('Expand')
        }
        describeChild
    >
        <span>
            <SButton
                size="small"
                color="inherit"
                disabled={forced}
                aria-expanded={expanded}
                data-action="toggle-field"
                startIcon={expanded ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                onClick={onToggle}
            >
                {summary}
            </SButton>
        </span>
    </Tooltip>
);

const SButton = styled(Button)`
    min-height: 40px;
    text-transform: none;
    font-family: monospace;
    font-size: ${({ theme }) => theme.typography.small.fontSize};
    color: ${({ theme }) => theme.palette.text.secondary};
`;
