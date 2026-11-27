import { observer } from 'mobx-react-lite';
import type { TLiteralDto } from '@story/protocol';
import { EditorHeader } from '../../features/resourceEditor/EditorHeader';
import { FormCenter } from '../../components/layout/FormCenter';
import { FormMeta } from '../../components/layout/FormMeta';
import { FormPage } from '../../components/layout/FormPage';
import { FormFields } from '../../components/form/FormFields';
import { FormStringListInput } from '../../components/form/FormStringListInput';
import { Notices } from '../../features/resourceEditor/Notices';
import { modals, router } from '../../shell';
import { useLeaveGuard } from '../../features/resourceEditor/useLeaveGuard';
import type { StructureEditorStore } from './StructureEditorStore';
import {
    literalRowState,
    literalRowsWithValues,
    renamedHint,
} from './literalRows';
import { usagesOf } from './structureText';

type TProps = {
    editor: StructureEditorStore;
};

const scopeText = (literal: TLiteralDto): string => {
    switch (literal.scope) {
        case 'global':
            return _('Global, in');
        case 'local':
            return _('Local to');
        case 'private':
            return _('Private to class %s, in', literal.owner ?? '');
    }
};

export const LiteralEditor = observer(({ editor }: TProps) => {
    const { literal } = editor;
    const { base, draft } = literal;
    useLeaveGuard(literal, { label: base?.name ?? '', keeps: editor.keeps });
    const notices = <Notices store={literal} what={_('literal')} />;

    if (!base || !draft) {
        return (
            <FormCenter>
                <div>
                    {editor.notFound
                        ? _('There is no literal "%s".', editor.name ?? '')
                        : _('Select a literal or a type on the left.')}
                </div>
                {notices}
            </FormCenter>
        );
    }

    const usages = usagesOf(editor.structure.types, base.name);

    const onDelete = async () => {
        const ok = await modals.confirm({
            title: _('Delete literal %s?', base.name),
            message: _(
                'This removes it from %s. It is refused while a type still uses it.',
                base.file
            ),
            danger: true,
        });
        if (ok && (await editor.removeLiteral()))
            router.navigate(
                base.owner
                    ? {
                          page: 'structure',
                          section: 'classes',
                          name: base.owner,
                      }
                    : { page: 'structure', section: 'literals' },
                { replace: true }
            );
    };

    return (
        <FormPage>
            <EditorHeader
                title={base.name}
                chip={
                    base.owner
                        ? _('Private literal of %s', base.owner)
                        : undefined
                }
                store={literal}
                onDelete={() => void onDelete()}
            />
            <FormMeta>
                <span data-meta="scope">
                    {scopeText(base)} <code>{base.file}</code>
                </span>
                <span data-meta="usages">
                    {usages.length === 0
                        ? _('Not used by any type')
                        : _('Used by %s', usages.join(', '))}
                </span>
            </FormMeta>
            {notices}
            <FormFields>
                <FormStringListInput
                    label={_('Values')}
                    helperText={_(
                        'Renaming a value renames it where it is used; a used value cannot be removed.'
                    )}
                    diagnostics={literal.diagnostics.filter(
                        (d) => d.field === 'values'
                    )}
                    value={draft.map((row) => row.value)}
                    onChange={(values) =>
                        editor.setLiteralRows(
                            literalRowsWithValues(draft, values ?? [])
                        )
                    }
                    hintOf={(index) => renamedHint(draft[index])}
                    stateOf={(index) => literalRowState(draft[index])}
                    disabled={literal.saving}
                    dataField="values"
                />
            </FormFields>
        </FormPage>
    );
});
