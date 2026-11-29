import { useRef } from 'react';
import UploadIcon from '@mui/icons-material/Upload';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
import { ACCEPTED_IMAGE_TYPES } from './imageUpload';

type TProps = {
    busy: boolean;
    disabled: boolean;
    onFile: (file: File) => void;
};

export const ImageFilePicker = ({ busy, disabled, onFile }: TProps) => {
    const input = useRef<HTMLInputElement>(null);
    return (
        <>
            <TooltipIconButton
                title={_('Upload image')}
                icon={UploadIcon}
                busy={busy}
                disabled={disabled}
                data-action="upload-image"
                onClick={() => input.current?.click()}
            />
            <input
                ref={input}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES}
                hidden
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) onFile(file);
                }}
            />
        </>
    );
};
