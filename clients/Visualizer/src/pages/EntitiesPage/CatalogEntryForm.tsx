import { Link } from '@mui/material';
import { LoadingState } from '../../components/feedback/LoadingState';
import { observer } from 'mobx-react-lite';
import { isCode, type TStructTypeDto } from '@story/protocol';
import { EditorHeader } from '../../features/resourceEditor/EditorHeader';
import { FormCenter } from '../../components/layout/FormCenter';
import { FormMeta } from '../../components/layout/FormMeta';
import { FormPage } from '../../components/layout/FormPage';
import { FormFields } from '../../components/form/FormFields';
import { ObjectEditor } from '../../features/valueEditors/ObjectEditor/ObjectEditor';
import { useLeaveGuard } from '../../features/resourceEditor/useLeaveGuard';
import { Notices } from '../../features/resourceEditor/Notices';
import { router } from '../../shell';
import type { CatalogFormStore } from './CatalogFormStore';
import { confirmDelete } from './entityDialogs';
import { displayText } from '../../domain/passageText';

type TProps = {
    store: CatalogFormStore;
    type: TStructTypeDto | undefined;
};

export const CatalogEntryForm = observer(({ store, type }: TProps) => {
    const { resource } = store;
    const { base, draft } = resource;
    useLeaveGuard(resource, {
        label: base ? displayText(draft?.name, base.id) : '',
        keeps: store.keeps,
    });
    const notices = <Notices store={resource} what={_('entry')} />;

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
                <div>
                    {_(
                        'Select a %s on the left, or add one.',
                        type?.name ?? _('entry')
                    )}
                </div>
                {notices}
            </FormCenter>
        );
    }

    const onDelete = async () => {
        const ok = await confirmDelete({
            title: _('Delete %s "%s"?', base.type, base.id),
            message: _(
                'This removes it from %s. Values that point at it are cleared.',
                base.file
            ),
            preview: () =>
                store.entities.catalogDeleteReferences(base.catalog, base.id),
        });
        if (!ok) return;
        if (await store.remove())
            router.navigate(
                { page: 'catalog', catalog: base.catalog },
                { replace: true }
            );
    };

    const diagnosticsOf = (path: string) =>
        resource.diagnostics.filter((d) => d.field === `values.${path}`);

    return (
        <FormPage>
            <EditorHeader
                title={displayText(draft.name, base.id)}
                store={resource}
                onDelete={() => void onDelete()}
            />
            <FormMeta>
                <span>
                    {_('id')}: <code>{base.id}</code>
                </span>
                <span>
                    <code>{base.file}</code>
                </span>
                <Link
                    href={router.href({
                        page: 'structure',
                        section: 'classes',
                        name: base.type,
                    })}
                >
                    {base.type}
                </Link>
            </FormMeta>
            {notices}
            <FormFields>
                <ObjectEditor
                    ariaLabel={base.type}
                    value={draft}
                    onChange={(next) => {
                        if (!isCode(next)) store.setValues(next);
                    }}
                    fields={type?.fields}
                    diagnosticsOf={diagnosticsOf}
                    hideViewToggle
                    dataField="values"
                />
            </FormFields>
        </FormPage>
    );
});
