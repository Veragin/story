import { observer } from 'mobx-react-lite';
import { AppDialog } from '../../components/dialog/AppDialog';
import { DialogButtons } from '../../components/dialog/DialogButtons';
import { displayText } from '../../domain/passageText';
import { useEffect } from 'react';
import { useModules } from '../../app/useModules';
import { ChapterInfoAlerts } from './ChapterInfoAlerts';
import { ChapterInfoEditorForm } from './ChapterInfoEditorForm';
import { useChapterInfoEditor } from './useChapterInfoEditor';

type TProps = {
    chapterId: string;
    onClose: () => void;
};

export const ChapterInfoDialog = observer(({ chapterId, onClose }: TProps) => {
    const store = useChapterInfoEditor(chapterId);
    const { structure } = useModules();
    useEffect(() => structure.start(), [structure]);

    const close = () => {
        store.discard();
        onClose();
    };
    const save = async () => {
        if (await store.save()) onClose();
    };
    const title = store.chapter
        ? displayText(store.chapter.title, chapterId)
        : chapterId;

    return (
        <AppDialog
            title={_('Chapter %s', title)}
            size="md"
            onClose={close}
            error={store.resource.loadError ?? store.resource.saveError}
            actions={
                <DialogButtons
                    onClose={close}
                    cancelLabel={
                        store.resource.dirty ? _('Discard') : _('Close')
                    }
                    onConfirm={() => void save()}
                    label={_('Save')}
                    busyLabel={_('Saving…')}
                    busy={store.resource.saving}
                    disabled={
                        !store.resource.dirty || store.resource.stale !== null
                    }
                />
            }
        >
            <ChapterInfoAlerts store={store} />
            <ChapterInfoEditorForm store={store} structure={structure} />
        </AppDialog>
    );
});
