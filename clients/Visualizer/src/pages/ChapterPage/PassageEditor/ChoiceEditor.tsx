import type { TLinkDto } from '@story/protocol';
import { FormFunctionEditor } from '../../../features/valueEditors/FormFunctionEditor';
import { FormMaybeCodeNumberInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeNumberInput';
import { FormMaybeCodeTextInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeTextInput';
import { FormMaybeCodeAutocompleteInput } from '../../../features/valueEditors/maybeCode/FormMaybeCodeAutocompleteInput';
import { nestedDiagnostics } from '../../../components/inputs/inputTypes';
import { CostField } from '../CostField/CostField';
import { DiagnosticsList } from '../../../features/resourceEditor/DiagnosticsList';
import { setField } from './listUtils';
import { createTargetOption } from './passageFromText';
import type { TDiag, TOptionsProps } from './types';

type TProps = TOptionsProps & {
    choice: TLinkDto;
    path: string;
    onChange: (choice: TLinkDto) => void;
    diag: TDiag;
};

export const ChoiceEditor = ({
    choice,
    path,
    onChange,
    diag,
    passageOptions,
    itemOptions,
    passageCreator,
}: TProps) => {
    const set = <K extends keyof TLinkDto>(
        key: K,
        value: TLinkDto[K] | undefined
    ) => onChange(setField(choice, key, value));
    return (
        <>
            <DiagnosticsList diagnostics={diag(path)} />
            <FormMaybeCodeTextInput
                label={_('Text')}
                value={choice.text}
                onChange={(v) => set('text', v ?? '')}
                diagnostics={diag(`${path}.text`)}
                dataField={`${path}.text`}
            />
            <FormMaybeCodeAutocompleteInput
                label={_('Target passage')}
                value={choice.passageId}
                onChange={(v) => set('passageId', v ?? '')}
                options={passageOptions}
                {...createTargetOption(passageCreator, choice.text)}
                diagnostics={diag(`${path}.passageId`)}
                dataField={`${path}.passageId`}
            />
            <FormMaybeCodeNumberInput
                label={_('Auto priority')}
                value={choice.autoPriortiy}
                onChange={(v) => set('autoPriortiy', v)}
                optional
                diagnostics={diag(`${path}.autoPriortiy`)}
                dataField={`${path}.autoPriortiy`}
            />
            <CostField
                label={_('Cost')}
                value={choice.cost}
                onChange={(v) => set('cost', v)}
                optional
                items={itemOptions}
                diagnostics={diag(`${path}.cost`)}
                diagnosticsOf={nestedDiagnostics(diag, `${path}.cost`)}
                dataField={`${path}.cost`}
            />
            <FormFunctionEditor
                label={_('On finish')}
                value={choice.onFinish}
                onChange={(v) => set('onFinish', v)}
                optional
                emptyCode="() => {}"
                placeholder={_('What happens when the choice is picked')}
                diagnostics={diag(`${path}.onFinish`)}
                dataField={`${path}.onFinish`}
            />
        </>
    );
};
