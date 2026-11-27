import type { ReactNode } from 'react';
import { styled } from '@mui/material';
import { AddButton } from '../../components/buttons/AddButton';
import { spacingCss } from '@story/ui';
import {
    inferTypeRef,
    isCode,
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
        <SList data-field={dataField} aria-label={ariaLabel} role="list">
            {items.map((item, index) => {
                const rowLabel = `${ariaLabel} ${index + 1}`;
                const change = (next: TValue) => rows.set(index, next);
                return (
                    <InlineRow key={rows.keys[index]} role="listitem">
                        <div>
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
                        </div>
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
                    disabled={disabled}
                    data-action="add-item"
                    onClick={add}
                />
            </SAdd>
        </SList>
    );
};

const SList = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
    min-width: 0;
    width: 100%;
`;

const SAdd = styled('div')`
    display: flex;
`;
