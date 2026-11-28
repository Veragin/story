import { useEffect, useMemo } from 'react';
import { styled, Typography } from '@mui/material';
import { observer } from 'mobx-react-lite';
import type { TImageDto, TImageOwner, TMaybeCode } from '@story/protocol';
import { dirName, imageDescription } from '@story/shared';
import { spacingCss } from '@story/ui';
import { useModules } from '../../app/useModules';
import { storeUi } from '../../shell/storeUi';
import type { StoryModule } from '../../modules/StoryModule/StoryModule';
import {
    mentionNameOf,
    type TMentionStores,
} from '../../modules/AiModule/aiMentions';
import type { TInputProps } from '../../components/inputs/inputTypes';
import { CodeFallback } from '../valueEditors/maybeCode/CodeFallback';
import { codeToText } from '../../domain/values/codeLiterals';
import { ImageDescriptionInput } from './ImageDescriptionInput';
import { ImageEditorStore } from './ImageEditorStore';
import { ImagePreview } from './ImagePreview';
import { ImageActions } from './ImageActions';

type TProps = Omit<
    TInputProps<TMaybeCode<string>, string>,
    'value' | 'onChange'
> & {
    owner: TImageOwner;
    id: string;
    // without onChange there is no description, only the image
    value?: TMaybeCode<string>;
    onChange?: (description: string) => void;
    onImageChange?: (image: TImageDto) => void;
    // the owner's source file; with it the description may link another image with `@<path relative to it>`
    linkFrom?: string;
    info?: Pick<StoryModule, 'info'>;
    mentions?: TMentionStores;
};

export const ImageEditor = observer(
    ({
        owner,
        id,
        value,
        onChange,
        onImageChange,
        hasError,
        disabled,
        ariaLabel,
        dataField,
        linkFrom,
        info: infoOverride,
        mentions: mentionsOverride,
    }: TProps) => {
        const { ai, entities, story, image: images } = useModules();
        const info = infoOverride ?? story;
        const mentions = mentionsOverride ?? {
            entities,
            passages: ai.passages,
        };
        const linkDir =
            onChange && linkFrom !== undefined ? dirName(linkFrom) : undefined;
        const store = useMemo(
            () =>
                new ImageEditorStore({
                    images,
                    ui: storeUi,
                    owner,
                    id,
                    linkDir,
                }),
            [images, owner, id, linkDir]
        );
        useEffect(() => store.start(), [store]);

        const text = typeof value === 'string' ? value : '';
        const { link, shown, loadingOwn, loading, missingLink } =
            store.preview(text);
        const linked = link !== undefined;

        const changed = (saved: TImageDto | null) => {
            if (saved) onImageChange?.(saved);
        };
        const upload = async (file: File) => changed(await store.upload(file));
        const generate = async () =>
            changed(await store.generate(value, linkFrom));
        const remove = async () => changed(await store.remove());

        const descriptionProps = onChange && {
            value: value ?? '',
            onChange: (description: string) => {
                store.descriptionEdited();
                onChange(description);
            },
            hasError,
            disabled,
            placeholder:
                linkDir === undefined
                    ? _('What the picture shows')
                    : _('What the picture shows, or @ to link another image'),
            ariaLabel: _('%s description', ariaLabel),
            dataField: 'image-description',
        };

        const descriptionEditor = descriptionProps && (
            <CodeFallback
                {...descriptionProps}
                parse={codeToText}
                convertLabel={_('Convert to text')}
            >
                {(description) => (
                    <ImageDescriptionInput
                        {...descriptionProps}
                        value={description}
                        mentions={mentions}
                        files={store.files ?? []}
                        fromDir={linkDir}
                    />
                )}
            </CodeFallback>
        );
        const nameOf = mentionNameOf({
            project: mentions.entities.project,
            passages: mentions.passages.passages,
        });

        // the description keeps its place in every layout, so typing `@` does not remount it and drop the focus
        return (
            <SField data-field={dataField}>
                <SBody>
                    <ImagePreview
                        loading={loading}
                        shown={shown}
                        alt={
                            linked
                                ? ''
                                : imageDescription(text, nameOf) ||
                                  _('Image of %s', id)
                        }
                        linked={linked}
                    />
                    <SMain data-layout={shown ? 'beside-image' : 'inline'}>
                        {!loadingOwn && descriptionEditor}
                        {!loading && (
                            <ImageActions
                                store={store}
                                shown={shown}
                                linked={linked}
                                disabled={disabled}
                                generation={onChange && { ai, info }}
                                onUpload={(file) => void upload(file)}
                                onGenerate={() => void generate()}
                                onRemove={() => void remove()}
                            />
                        )}
                    </SMain>
                </SBody>
                {missingLink && (
                    <Typography
                        variant="caption"
                        color="error"
                        data-linked-image="missing"
                    >
                        {_('No story image at %s', missingLink)}
                    </Typography>
                )}
                {store.error && (
                    <Typography variant="caption" color="error">
                        {store.error}
                    </Typography>
                )}
                {store.filesError && (
                    <Typography variant="caption" color="error">
                        {store.filesError}
                    </Typography>
                )}
            </SField>
        );
    }
);

const SField = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
    width: 100%;
`;

const SBody = styled('div')`
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: ${spacingCss(1)};
`;

const SMain = styled('div')`
    flex: 1 1 200px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
    &[data-layout='inline'] {
        flex-direction: row;
        align-items: center;
        gap: ${spacingCss(1)};
    }
`;
