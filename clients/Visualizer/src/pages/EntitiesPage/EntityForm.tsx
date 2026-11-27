import { observer } from 'mobx-react-lite';
import { LoadingState } from '../../components/feedback/LoadingState';
import { EditorHeader } from '../../features/resourceEditor/EditorHeader';
import { FormCenter } from '../../components/layout/FormCenter';
import { FormMeta } from '../../components/layout/FormMeta';
import { FormPage } from '../../components/layout/FormPage';
import { FormFields } from '../../components/form/FormFields';
import { useLeaveGuard } from '../../features/resourceEditor/useLeaveGuard';
import { Notices } from '../../features/resourceEditor/Notices';
import { router } from '../../shell';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { confirmDelete } from './entityDialogs';
import { EntityFields } from './EntityFields';
import type { EntityFormStore } from './EntityFormStore';
import { displayText } from '../../domain/passageText';

type TProps = {
    store: EntityFormStore;
    structure: StructureModule;
};

const KIND_LABEL = {
    characters: () => _('character'),
    npcs: () => _('NPC'),
    locations: () => _('location'),
    items: () => _('item'),
};

export const EntityForm = observer(({ store, structure }: TProps) => {
    const { draft, base } = store.resource;
    useLeaveGuard(store.resource, {
        label: draft ? displayText(draft.name, draft.id) : '',
        keeps: store.keeps,
    });
    const notices = <Notices store={store.resource} what={_('entity')} />;

    if (store.loader.loading && !draft)
        return (
            <FormCenter>
                <LoadingState />
            </FormCenter>
        );
    if (store.loader.notFound) {
        return (
            <FormCenter>
                <div>
                    {_(
                        '"%s" does not exist (any more).',
                        store.selectedId ?? ''
                    )}
                </div>
                {notices}
            </FormCenter>
        );
    }
    if (!draft || !base) {
        return (
            <FormCenter>
                <div>{_('Select an entity on the left, or add one.')}</div>
                {notices}
            </FormCenter>
        );
    }

    const onDelete = async () => {
        const ok = await confirmDelete({
            title: _('Delete %s "%s"?', KIND_LABEL[base.kind](), base.id),
            message: _(
                'This removes it from %s and from the registry. Values that point at it are cleared.',
                base.file
            ),
            preview: () => store.entities.deleteReferences(base.kind, base.id),
        });
        if (!ok) return;
        if (await store.remove())
            router.navigate(
                { page: 'entities', kind: base.kind },
                { replace: true }
            );
    };

    return (
        <FormPage>
            <EditorHeader
                title={displayText(draft.name, draft.id)}
                store={store.resource}
                onDelete={() => void onDelete()}
            />
            <FormMeta>
                <span>
                    {_('id')}: <code>{draft.id}</code>
                </span>
                <span>
                    <code>
                        {base.file}
                        {base.line ? `:${base.line}` : ''}
                    </code>
                </span>
            </FormMeta>
            {notices}
            <FormFields>
                <EntityFields
                    store={store}
                    structure={structure}
                    draft={draft}
                />
            </FormFields>
        </FormPage>
    );
});
