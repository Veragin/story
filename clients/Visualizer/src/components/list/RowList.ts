import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';

export const RowList = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
    min-width: 0;
    width: 100%;
`;
