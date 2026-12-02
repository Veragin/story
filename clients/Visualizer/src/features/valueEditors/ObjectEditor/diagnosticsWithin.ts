import { isValueRecord, type TValue } from '@story/protocol';
import { nestedDiagnostics, type TDiagnosticsOf } from '../../../components/inputs/inputTypes';
import { isValueArray } from '../../../domain/values/valueSource';

const childEntries = (value: TValue): [string, TValue][] => {
    if (isValueArray(value)) return value.map((item, index) => [String(index), item]);
    return isValueRecord(value) ? Object.entries(value) : [];
};

export const hasDiagnosticsWithin = (diagnosticsOf: TDiagnosticsOf, value: TValue): boolean =>
    childEntries(value).some(
        ([key, child]) =>
            diagnosticsOf(key).length > 0 || hasDiagnosticsWithin(nestedDiagnostics(diagnosticsOf, key), child)
    );
