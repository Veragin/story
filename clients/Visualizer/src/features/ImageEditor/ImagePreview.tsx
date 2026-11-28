import { styled } from '@mui/material';
import { LoadingState } from '../../components/feedback/LoadingState';
import type { TShownImage } from './ImageEditorStore';

type TProps = {
    loading: boolean;
    shown: TShownImage | undefined;
    alt: string;
    linked: boolean;
};

export const ImagePreview = ({ loading, shown, alt, linked }: TProps) => {
    if (loading) return <LoadingState />;
    if (!shown) return null;
    return (
        <SPreview
            src={shown.url}
            alt={alt}
            title={shown.file}
            data-linked-image={linked ? shown.file : undefined}
        />
    );
};

const SPreview = styled('img')`
    display: block;
    max-height: 240px;
    object-fit: contain;
    border-radius: 4px;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 50%;
`;
