import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';

export const FormPage = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(1.5)};
    padding: ${spacingCss(2)} ${spacingCss(3)} ${spacingCss(6)};
    max-width: 920px;
`;
