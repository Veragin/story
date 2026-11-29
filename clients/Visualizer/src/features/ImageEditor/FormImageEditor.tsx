import { styled, Tooltip } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { createFormInput } from '../../components/form/createFormInput';
import { ImageEditor } from './ImageEditor';

export const FormImageEditor = createFormInput(ImageEditor, '', {
    wrap: false,
    actions: ({ actions }) => (
        <>
            {actions}
            <Tooltip
                title={_(
                    'An upload is written right away. The description is written on Save.'
                )}
            >
                <SInfo
                    tabIndex={0}
                    aria-hidden={false}
                    aria-label={_('About saving the image')}
                />
            </Tooltip>
        </>
    ),
});

const SInfo = styled(InfoOutlinedIcon)`
    color: ${({ theme }) => theme.palette.text.secondary};
    font-size: 14px;
    cursor: help;
`;
