import { styled } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { observer } from 'mobx-react-lite';
import { spacingCss } from '@story/ui';
import type { AiModule } from '../../modules/AiModule/AiModule';
import type { StoryModule } from '../../modules/StoryModule/StoryModule';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
import { DeleteButton } from '../../components/buttons/DeleteButton';
import { VIEW_TOGGLE_WIDTH } from '../../components/buttons/ViewToggle';
import { GenerateImageButton } from './GenerateImageButton';
import { ImageFilePicker } from './ImageFilePicker';
import type { ImageEditorStore, TShownImage } from './ImageEditorStore';
import { downloadFile } from './download';

type TProps = {
    store: ImageEditorStore;
    shown: TShownImage | undefined;
    linked: boolean;
    disabled?: boolean;
    generation?: { ai: AiModule; info: Pick<StoryModule, 'info'> };
    onUpload: (file: File) => void;
    onGenerate: () => void;
    onRemove: () => void;
};

export const ImageActions = observer(
    ({
        store: { image, busy },
        shown,
        linked,
        disabled,
        generation,
        onUpload,
        onGenerate,
        onRemove,
    }: TProps) => {
        const uploadButtons = (
            <SUploadButtons>
                <ImageFilePicker
                    busy={busy === 'upload' || busy === 'remove'}
                    disabled={!!disabled || !image || busy === 'generate'}
                    onFile={onUpload}
                />
                {generation && (
                    <GenerateImageButton
                        ai={generation.ai}
                        info={generation.info}
                        busy={busy === 'generate'}
                        disabled={disabled || !image || busy !== null}
                        onClick={onGenerate}
                    />
                )}
            </SUploadButtons>
        );
        if (!shown) return <SActions>{uploadButtons}</SActions>;
        return (
            <SActions>
                <TooltipIconButton
                    title={_('Download image')}
                    icon={DownloadIcon}
                    data-action="download-image"
                    onClick={() => downloadFile(shown.url, shown.file)}
                />
                {uploadButtons}
                {!linked && (
                    <DeleteButton
                        iconOnly
                        label={_('Delete image')}
                        disabled={disabled || busy !== null}
                        data-action="remove-image"
                        onClick={onRemove}
                    />
                )}
            </SActions>
        );
    }
);

const SActions = styled('div')`
    display: flex;
    align-items: flex-start;
    gap: ${spacingCss(0.5)};
`;

const SUploadButtons = styled('div')`
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: ${VIEW_TOGGLE_WIDTH}px;
    gap: ${spacingCss(0.5)};
`;
