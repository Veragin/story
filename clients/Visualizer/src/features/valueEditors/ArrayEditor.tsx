import type { ReactNode } from 'react';
import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import { AddButton } from '../../components/buttons/AddButton';
import {
    inferTypeRef,
    isCode,
    isValueRecord,
    typeDefault,
    type TMaybeCode,
    type TTypeRef,
    type TValue,
} from '@story/protocol';
import { CodeValue } from './maybeCode/CodeValue';
import {
    nestedDiagnostics,
    noDiagnosticsOf,
    type TDiagnosticsOf,
    type TInputProps,
} from '../../components/inputs/inputTypes';
import { useTypeContext } from '../../domain/structure/structureContext';
import { useRowList } from '../../components/list/useRowList';
import { RowList } from '../../components/list/RowList';
import { isValueArray, parseAs } from '../../domain/values/valueSource';
import { RowActions } from '../../components/buttons/RowActions';
import { ValueEditor } from './ValueEditor';
import { InlineRow } from '../../components/layout/InlineRow';

const parseArray = parseAs(isValueArray);
const UNTYPED_ITEM: TTypeRef = { t: 'string' };

type TProps = TInputProps<TMaybeCode<TValue[]>, TValue[]> & {
    itemType?: TTypeRef;
    renderItem?: (
        item: TValue,
        onChange: (value: TValue) => void,
        index: number
    ) => ReactNode;
    diagnosticsOf?: TDiagnosticsOf;
    newItem?: () => TValue;
};

const newItemType = (items: TValue[]): TTypeRef => {
    if (items.length === 0) return UNTYPED_ITEM;
    const inferred = inferTypeRef(items);
    return inferred.t === 'array' ? inferred.of : UNTYPED_ITEM;
};

export const ArrayEditor = ({
    value,
    onChange,
    itemType,
    renderItem,
    diagnosticsOf = noDiagnosticsOf,
    newItem,
    hasError,
    disabled,
    ariaLabel,
    dataField,
}: TProps) => {
    const items = isCode(value) ? [] : value;
    const rows = useRowList(items, onChange);
    const typeContext = useTypeContext();

    if (isCode(value)) {
        return (
            <CodeValue
                code={value.code}
                parse={parseArray}
                fallback={[]}
                onChange={onChange}
                hasError={hasError}
                disabled={disabled}
                ariaLabel={ariaLabel}
            />
        );
    }

    const add = () =>
        rows.add(
            newItem
                ? newItem()
                : typeDefault(itemType ?? newItemType(items), typeContext)
        );

    return (
        <RowList data-field={dataField} aria-label={ariaLabel} role="list">
            {items.map((item, index) => {
                const rowLabel = `${ariaLabel} ${index + 1}`;
                const change = (next: TValue) => rows.set(index, next);
                return (
                    <InlineRow key={rows.keys[index]} role="listitem">
                        <SItem
                            data-record={
                                (!renderItem && isValueRecord(item)) ||
                                undefined
                            }
                        >
                            {renderItem ? (
                                renderItem(item, change, index)
                            ) : (
                                <ValueEditor
                                    type={itemType ?? inferTypeRef(item)}
                                    value={item}
                                    onChange={change}
                                    ariaLabel={rowLabel}
                                    hasError={
                                        diagnosticsOf(String(index)).length > 0
                                    }
                                    diagnosticsOf={nestedDiagnostics(
                                        diagnosticsOf,
                                        index
                                    )}
                                    disabled={disabled}
                                />
                            )}
                        </SItem>
                        <RowActions
                            index={index}
                            count={items.length}
                            onMove={rows.move}
                            onRemove={rows.remove}
                            disabled={disabled}
                            rowLabel={rowLabel}
                        />
                    </InlineRow>
                );
            })}
            <SAdd>
                <AddButton
                    label={_('Add item')}
                    disabled={disabled}
                    data-action="add-item"
                    onClick={add}
                />
            </SAdd>
        </RowList>
    );
};

const SAdd = styled('div')`
    display: flex;
`;

const SItem = styled('div')`
    &[data-record] {
        padding-left: ${spacingCss(1)};
        border-left: 2px solid ${({ theme }) => theme.palette.border.subtle};
    }
`;
