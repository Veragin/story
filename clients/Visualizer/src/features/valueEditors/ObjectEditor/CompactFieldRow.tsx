import { styled, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { observer } from 'mobx-react-lite';
import { spacingCss } from '@story/ui';
import {
    isValueRecord,
    type TDiagnosticDto,
    type TTypeRef,
    type TValue,
} from '@story/protocol';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import { FieldDiagnostics } from '../../../components/form/FieldDiagnostics';
import type { TDiagnosticsOf } from '../../../components/inputs/inputTypes';
import { isValueArray, toMaybeCode } from '../../../domain/values/valueSource';
import { fieldCountText, itemCountText } from '../../../utils/countText';
import { ValueEditor } from '../ValueEditor';
import { hasDiagnosticsWithin } from './diagnosticsWithin';
import { FieldKeyLabel, type TKeyTone } from './FieldKeyLabel';
import { NestedToggle } from './NestedToggle';
import { ObjectViewToggle } from './ObjectViewToggle';

type TProps = {
    fieldKey: string;
    type: TTypeRef;
    value: TValue;
    onChange: (value: TValue) => void;
    onRemove?: () => void;
    optional?: boolean;
    description?: string;
    warning?: string;
    diagnostics: readonly TDiagnosticDto[];
    diagnosticsOf: TDiagnosticsOf;
    open: boolean;
    onToggle: () => void;
    disabled?: boolean;
};

const isNestedType = (type: TTypeRef) =>
    type.t === 'object' || type.t === 'struct' || type.t === 'array';

const nestedSummary = (value: TValue) => {
    if (isValueArray(value)) return `[ ${itemCountText(value.length)} ]`;
    if (isValueRecord(value))
        return `{ ${fieldCountText(Object.keys(value).length)} }`;
    return _('code');
};

const keyTone = (hasError: boolean, warning?: string): TKeyTone => {
    if (hasError) return 'error';
    return warning ? 'warning' : 'default';
};

export const CompactFieldRow = observer(
    ({
        fieldKey,
        type,
        value,
        onChange,
        onRemove,
        optional,
        description,
        warning,
        diagnostics,
        diagnosticsOf,
        open,
        onToggle,
        disabled,
    }: TProps) => {
        const hasError = diagnostics.length > 0;
        const nested = isNestedType(type);
        const forced = nested && hasDiagnosticsWithin(diagnosticsOf, value);
        const expanded = forced || open;
        const editor = (
            <ValueEditor
                type={type}
                value={value}
                onChange={onChange}
                ariaLabel={fieldKey}
                hasError={hasError}
                diagnosticsOf={diagnosticsOf}
                hideViewToggle
                disabled={disabled}
            />
        );

        return (
            <SRow
                data-form-field={fieldKey}
                data-expanded={nested ? String(expanded) : undefined}
            >
                <SLine>
                    <FieldKeyLabel
                        fieldKey={fieldKey}
                        type={type}
                        optional={optional}
                        description={description}
                        tone={keyTone(hasError || forced, warning)}
                    />
                    <SInput>
                        <SValue>
                            {nested ? (
                                <NestedToggle
                                    summary={nestedSummary(value)}
                                    expanded={expanded}
                                    forced={forced}
                                    onToggle={onToggle}
                                />
                            ) : (
                                editor
                            )}
                        </SValue>
                        {nested && expanded && type.t === 'object' && (
                            <ObjectViewToggle
                                value={toMaybeCode(value, isValueRecord)}
                                onChange={onChange}
                                disabled={disabled}
                                ariaLabel={fieldKey}
                            />
                        )}
                        {onRemove && (
                            <SRemove data-remove>
                                <TooltipIconButton
                                    title={_('Remove %s', fieldKey)}
                                    icon={CloseIcon}
                                    disabled={disabled}
                                    data-action="remove-field"
                                    onClick={onRemove}
                                />
                            </SRemove>
                        )}
                    </SInput>
                </SLine>
                {warning && (
                    <SSpan>
                        <Typography variant="caption" color="warning.main">
                            {warning}
                        </Typography>
                    </SSpan>
                )}
                {hasError && (
                    <SSpan>
                        <FieldDiagnostics diagnostics={diagnostics} />
                    </SSpan>
                )}
                {nested && expanded && <SNested>{editor}</SNested>}
            </SRow>
        );
    }
);

const SRow = styled('div')`
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    row-gap: 2px;
    min-width: 0;
`;

const SLine = styled('div')`
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    align-items: start;
    min-width: 0;

    @media (hover: hover) {
        & [data-remove] {
            opacity: 0;
        }
        &:hover [data-remove],
        &:focus-within [data-remove] {
            opacity: 1;
        }
    }
`;

const SInput = styled('div')`
    display: flex;
    align-items: flex-start;
    gap: ${spacingCss(0.5)};
    min-width: 0;
`;

const SValue = styled('div')`
    flex: 1;
    min-width: 0;
`;

const SRemove = styled('span')`
    display: flex;
    align-items: center;
    min-height: 40px;
`;

const SSpan = styled('div')`
    grid-column: 1 / -1;
    min-width: 0;
`;

const SNested = styled('div')`
    grid-column: 1 / -1;
    min-width: 0;
    margin-left: ${spacingCss(0.5)};
    padding-left: ${spacingCss(1)};
    border-left: 2px solid ${({ theme }) => theme.palette.border.subtle};
`;
