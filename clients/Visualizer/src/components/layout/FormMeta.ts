import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import { HintText } from '../feedback/HintText';

export const FormMeta = styled(HintText)`
    display: flex;
    flex-wrap: wrap;
    gap: ${spacingCss(2)};
`;
