import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { writeResult } from '../../core/http/writeResult';
import { CreateDialog } from '../../components/dialog/CreateDialog';
import { useCreateForm } from '../../components/dialog/useCreateForm';
import { FormAutocompleteInput } from '../../components/form/FormAutocompleteInput';
import { FormRadioInput } from '../../components/form/FormRadioInput';
import { TitleIdInput } from '../../components/form/TitleIdInput';
import { useTitleId } from '../../components/form/useTitleId';
import type { TimelineStore } from './TimelineStore';

type TKind = 'chapter' | 'trigger';

const isKind = (value: string): value is TKind =>
    value === 'chapter' || value === 'trigger';

type TProps = {
    store: TimelineStore;
    time: number;
    onCreated: (id: string) => void;
    onClose: () => void;
};

export const AddTimelineItemDialog = observer(
    ({ store, time, onCreated, onClose }: TProps) => {
        const chapters = store.chapterIds;
        const locations = store.project?.locations ?? [];
        const selectedChapter =
            store.uiState.selected?.kind === 'chapter'
                ? store.uiState.selected.id
                : undefined;
        const [kind, setKind] = useState<TKind>('chapter');
        const [chapterId, setChapterId] = useState(
            selectedChapter ?? chapters[0] ?? ''
        );
        const [location, setLocation] = useState(locations[0]?.id ?? '');

        const isTaken = (candidate: string) =>
            kind === 'chapter'
                ? store.chapters.has(candidate)
                : store.triggers.has(candidate);
        const titleId = useTitleId(kind, isTaken);
        const { id } = titleId;
        const title = titleId.title.trim();

        const create = useCreateForm({
            id: { value: id, isTaken },
            invalid: kind === 'chapter' ? location === '' : chapterId === '',
            submit: () =>
                writeResult(async () => {
                    if (kind === 'chapter') {
                        const chapter = await store.createChapter({
                            chapterId: id,
                            title,
                            location,
                            start: time,
                        });
                        return chapter.chapterId;
                    }
                    const trigger = await store.createTrigger({
                        chapterId,
                        triggerId: id,
                        name: title,
                        time,
                    });
                    return trigger.triggerId;
                }),
            onCreated,
        });

        return (
            <CreateDialog
                form={create}
                title={_('Add to the timeline')}
                size="xs"
                label={_('Add')}
                busyLabel={_('Adding…')}
                onClose={onClose}
            >
                <FormRadioInput
                    label={_('Kind')}
                    row
                    value={kind}
                    onChange={(next = 'chapter') => {
                        if (isKind(next)) setKind(next);
                    }}
                    options={[
                        { id: 'chapter', label: _('Chapter') },
                        { id: 'trigger', label: _('Time trigger') },
                    ]}
                    dataField="kind"
                />
                <TitleIdInput
                    state={titleId}
                    autoFocus
                    label={kind === 'chapter' ? _('Title') : _('Name')}
                    idError={create.idError}
                />
                {kind === 'chapter' ? (
                    <FormAutocompleteInput
                        label={_('Location')}
                        value={location}
                        onChange={(next) => setLocation(next ?? '')}
                        options={locations.map((l) => ({
                            id: l.id,
                            label: l.name,
                        }))}
                        dataField="location"
                    />
                ) : (
                    <FormAutocompleteInput
                        label={_('Chapter')}
                        value={chapterId}
                        onChange={(next) => setChapterId(next ?? '')}
                        options={chapters.map((c) => ({
                            id: c,
                            label: store.chapterTitle(c),
                        }))}
                        dataField="chapterId"
                    />
                )}
            </CreateDialog>
        );
    }
);
