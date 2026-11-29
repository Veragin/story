import { Button, styled } from '@mui/material';
import { observer } from 'mobx-react-lite';
import { STORY_LANDING_IMAGE_ID } from '@story/protocol';
import { showToast } from '@story/ui';
import { StaleAlert } from '../../features/resourceEditor/StaleAlert';
import { RestoredAlert } from '../../features/resourceEditor/RestoredAlert';
import { LoadingState } from '../../components/feedback/LoadingState';
import { ImageEditor } from '../../features/ImageEditor/ImageEditor';
import { FormField } from '../../components/form/FormField';
import { FormFields } from '../../components/form/FormFields';
import type { StoryModule } from '../../modules/StoryModule/StoryModule';
import { StorySettingsFields } from './StorySettingsFields';
import type { SettingsStore } from './SettingsStore';

type TProps = {
    store: SettingsStore;
    story: Pick<StoryModule, 'reload'>;
};

export const GeneralSettings = observer(({ store, story }: TProps) => {
    const save = async () => {
        if (await store.save()) {
            showToast(_('Story settings saved'), { variant: 'success' });
        }
    };

    if (!store.value)
        return store.resource.status === 'error' ? null : <LoadingState />;

    return (
        <FormFields>
            <StaleAlert source={store.resource} what={_('story')} />
            <RestoredAlert source={store.resource} />
            <StorySettingsFields
                value={store.value}
                onChange={store.setValue}
                errors={store.submitted ? store.errors : {}}
                disabled={store.resource.saving}
            />
            <FormField
                label={_('Landing image')}
                helperText={_(
                    'Shown on the start screen of the player. An upload is written right away.'
                )}
            >
                <ImageEditor
                    owner="story"
                    id={STORY_LANDING_IMAGE_ID}
                    ariaLabel={_('Landing image')}
                    onImageChange={() => void story.reload()}
                />
            </FormField>
            <SActions>
                <Button
                    variant="contained"
                    onClick={() => void save()}
                    disabled={store.resource.saving || store.submitBlocked}
                    data-action="save-story-settings"
                >
                    {store.resource.saving ? _('Saving…') : _('Save')}
                </Button>
            </SActions>
        </FormFields>
    );
});

const SActions = styled('div')`
    display: flex;
    justify-content: flex-end;
`;
