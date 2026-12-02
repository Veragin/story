import { Chip, styled } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { observer } from 'mobx-react-lite';
import { spacingCss } from '@story/ui';
import {
    inferTypeRef,
    typeDefault,
    type TFieldDesc,
    type TValue,
    type TValueRecord,
} from '@story/protocol';
import {
    nestedDiagnostics,
    type TDiagnosticsOf,
} from '../../../components/inputs/inputTypes';
import { useExpandedRows } from '../../../components/list/useExpandedRows';
import { useTypeContext } from '../../../domain/structure/structureContext';
import { CompactFieldRow } from './CompactFieldRow';
import { CustomFieldAdder } from './CustomFieldAdder';

type TProps = {
    value: TValueRecord;
    onChange: (value: TValueRecord) => void;
    fields?: readonly TFieldDesc[];
    allowCustomFields: boolean;
    diagnosticsOf: TDiagnosticsOf;
    disabled?: boolean;
};

const withoutKey = (record: TValueRecord, key: string): TValueRecord =>
    Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export const ObjectFieldsView = observer(
    ({
        value,
        onChange,
        fields = [],
        allowCustomFields,
        diagnosticsOf,
        disabled,
    }: TProps) => {
        const context = useTypeContext();
        const rows = useExpandedRows<string>();
        const known = new Set(fields.map((field) => field.key));
        const extraKeys = Object.keys(value).filter((key) => !known.has(key));
        const setKey = (key: string) => (next: TValue) =>
            onChange({ ...value, [key]: next });
        const removeKey = (key: string) => () => {
            rows.remap((open) => (open === key ? undefined : open));
            onChange(withoutKey(value, key));
        };
        const rowProps = (key: string) => ({
            fieldKey: key,
            onChange: setKey(key),
            diagnostics: diagnosticsOf(key),
            diagnosticsOf: nestedDiagnostics(diagnosticsOf, key),
            open: rows.isOpen(key),
            onToggle: () => rows.toggle(key),
            disabled,
        });
        const shown = fields.filter(
            (field) => field.key in value || !field.optional
        );
        const missingOptional = fields.filter(
            (field) => field.optional && !(field.key in value)
        );

        return (
            <SGrid data-object-fields>
                {shown.map((field) => (
                    <CompactFieldRow
                        key={field.key}
                        {...rowProps(field.key)}
                        type={field.type}
                        value={
                            value[field.key] ?? typeDefault(field.type, context)
                        }
                        optional={field.optional}
                        description={field.description}
                        onRemove={
                            field.optional && !field.locked
                                ? removeKey(field.key)
                                : undefined
                        }
                    />
                ))}
                {extraKeys.map((key) => (
                    <CompactFieldRow
                        key={key}
                        {...rowProps(key)}
                        type={inferTypeRef(value[key])}
                        value={value[key]}
                        warning={
                            allowCustomFields
                                ? undefined
                                : _('Not a field of this type')
                        }
                        onRemove={removeKey(key)}
                    />
                ))}
                {missingOptional.length > 0 && (
                    <SSpan>
                        <SChips>
                            {missingOptional.map((field) => (
                                <Chip
                                    key={field.key}
                                    size="small"
                                    variant="outlined"
                                    icon={<AddIcon fontSize="small" />}
                                    label={field.key}
                                    disabled={disabled}
                                    data-action="add-optional-field"
                                    data-key={field.key}
                                    onClick={() =>
                                        setKey(field.key)(
                                            typeDefault(field.type, context)
                                        )
                                    }
                                />
                            ))}
                        </SChips>
                    </SSpan>
                )}
                {allowCustomFields && (
                    <SSpan>
                        <CustomFieldAdder
                            existingKeys={[...known, ...extraKeys]}
                            onAdd={(key, type) =>
                                setKey(key)(typeDefault(type, context))
                            }
                            disabled={disabled}
                        />
                    </SSpan>
                )}
            </SGrid>
        );
    }
);

const SGrid = styled('div')`
    display: grid;
    grid-template-columns: fit-content(40%) minmax(0, 1fr);
    column-gap: ${spacingCss(1)};
    row-gap: ${spacingCss(0.5)};
    align-items: start;
    min-width: 0;
`;

const SSpan = styled('div')`
    grid-column: 1 / -1;
    min-width: 0;
`;

const SChips = styled('div')`
    display: flex;
    flex-wrap: wrap;
    gap: ${spacingCss(0.5)};
`;
