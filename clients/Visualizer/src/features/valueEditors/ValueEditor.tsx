import { observer } from 'mobx-react-lite';
import {
    isCode,
    isValueRecord,
    type TTypeRef,
    type TValue,
} from '@story/protocol';
import { ArrayEditor } from './ArrayEditor';
import { CodeValue } from './maybeCode/CodeValue';
import { MaybeCodeAutocompleteInput } from './maybeCode/MaybeCodeAutocompleteInput';
import { MaybeCodeCheckbox } from './maybeCode/MaybeCodeCheckbox';
import { MaybeCodeNumberInput } from './maybeCode/MaybeCodeNumberInput';
import { MaybeCodeTextInput } from './maybeCode/MaybeCodeTextInput';
import { FunctionEditor } from './FunctionEditor';
import type {
    TDiagnosticsOf,
    TInputProps,
} from '../../components/inputs/inputTypes';
import { ObjectEditor } from './ObjectEditor/ObjectEditor';
import { optionsOf } from '../../domain/structure/option';
import { useStructureContext } from '../../domain/structure/structureContext';
import {
    functionToValue,
    isBoolean,
    isNumber,
    isString,
    isValueArray,
    parsePlainValue,
    toFunctionDto,
    toMaybeCode,
    valueToSource,
} from '../../domain/values/valueSource';

type TProps = TInputProps<TValue> & {
    type: TTypeRef;
    diagnosticsOf?: TDiagnosticsOf;
    hideViewToggle?: boolean;
};

export const ValueEditor = observer(
    ({
        type,
        value,
        onChange,
        diagnosticsOf,
        hideViewToggle,
        ...input
    }: TProps) => {
        const structure = useStructureContext();
        switch (type.t) {
            case 'string':
                return (
                    <MaybeCodeTextInput
                        {...input}
                        value={toMaybeCode(value, isString)}
                        onChange={onChange}
                    />
                );
            case 'number':
                return (
                    <MaybeCodeNumberInput
                        {...input}
                        value={toMaybeCode(value, isNumber)}
                        onChange={onChange}
                    />
                );
            case 'boolean':
                return (
                    <MaybeCodeCheckbox
                        {...input}
                        value={toMaybeCode(value, isBoolean)}
                        onChange={onChange}
                    />
                );
            case 'literal':
                return (
                    <MaybeCodeAutocompleteInput
                        {...input}
                        value={toMaybeCode(value, isString)}
                        onChange={onChange}
                        options={optionsOf(structure.literalValues(type.name))}
                        onCreateOption={(next) =>
                            structure.addLiteralValue(type.name, next)
                        }
                    />
                );
            case 'ref':
                return (
                    <MaybeCodeAutocompleteInput
                        {...input}
                        value={toMaybeCode(value, isString)}
                        onChange={onChange}
                        options={structure.refOptions(type.name)}
                    />
                );
            case 'array':
                return (
                    <ArrayEditor
                        {...input}
                        value={toMaybeCode(value, isValueArray)}
                        onChange={onChange}
                        itemType={type.of}
                        diagnosticsOf={diagnosticsOf}
                    />
                );
            case 'object':
                return (
                    <ObjectEditor
                        {...input}
                        value={toMaybeCode(value, isValueRecord)}
                        onChange={onChange}
                        fields={type.fields}
                        diagnosticsOf={diagnosticsOf}
                        hideViewToggle={hideViewToggle}
                    />
                );
            case 'struct': {
                const record = toMaybeCode(value, isValueRecord);
                return (
                    <ObjectEditor
                        {...input}
                        value={record}
                        onChange={onChange}
                        fields={structure.structFields(type.name)}
                        allowCustomFields={false}
                        diagnosticsOf={diagnosticsOf}
                        // a fixed shape has no code view of its own, only the way back from one
                        hideViewToggle={!isCode(record)}
                    />
                );
            }
            case 'function':
                return (
                    <FunctionEditor
                        {...input}
                        value={toFunctionDto(value)}
                        onChange={(next) => onChange(functionToValue(next))}
                    />
                );
            case 'code':
                return (
                    <CodeValue
                        {...input}
                        code={isCode(value) ? value.code : valueToSource(value)}
                        parse={parsePlainValue}
                        onChange={onChange}
                    />
                );
        }
    }
);
