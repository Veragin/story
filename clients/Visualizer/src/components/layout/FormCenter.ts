import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';

export const FormCenter = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(2)};
    align-items: center;
    justify-content: center;
    padding: ${spacingCss(6)};
    color: ${({ theme }) => theme.palette.text.secondary};
`;
