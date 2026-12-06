import { isCode, type TLinkDto, type TMaybeCode } from '@story/protocol';
import { CodeBlock } from './CodeBlock';
import { DiagnosticsList } from '../../../features/resourceEditor/DiagnosticsList';
import { FormSection } from '../../../components/form/FormSection';
import { ChoiceEditor } from './ChoiceEditor';
import { choiceHasDiagnostics } from './choiceSummary';
import { ChoiceSummary } from './ChoiceSummary';
import { replaceAt } from './listUtils';
import { NewChoiceInput } from './NewChoiceInput';
import { SAddButton, SChoice } from './styles';
import {
    indexAfterRemoving,
    useExpandedRows,
} from '../../../components/list/useExpandedRows';
import type { TDiag, TOptionsProps } from './types';

type TProps = TOptionsProps & {
    value: TMaybeCode<TLinkDto[]> | undefined;
    onChange: (value: TMaybeCode<TLinkDto[]> | undefined) => void;
    path: string;
    diag: TDiag;
};

export const Choices = ({
    value,
    onChange,
    path,
    diag,
    passageOptions,
    itemOptions,
    passageCreator,
    onOpenPassage,
}: TProps) => {
    const rows = useExpandedRows<number>();
    if (value === undefined) {
        return (
            <SAddButton
                label={_('Add choices')}
                caption={_('Choices')}
                onClick={() => onChange([])}
            />
        );
    }
    if (isCode(value)) {
        return (
            <FormSection title={_('Choices (code)')}>
                <CodeBlock
                    code={value.code}
                    onChange={(code) => onChange({ code })}
                    diagnostics={diag(path)}
                    ariaLabel={_('Choices code')}
                />
            </FormSection>
        );
    }
    const remove = (j: number) => {
        rows.remap(indexAfterRemoving(j));
        onChange(value.filter((_x, k) => k !== j));
    };
    return (
        <FormSection title={_('Choices')}>
            <DiagnosticsList diagnostics={diag(path)} />
            {value.map((choice, j) => {
                const choicePath = `${path}.${j}`;
                const hasError = choiceHasDiagnostics(diag, choicePath);
                const expanded = hasError || rows.isOpen(j);
                return (
                    <SChoice
                        key={j}
                        data-expanded={expanded ? 'true' : undefined}
                    >
                        <ChoiceSummary
                            choice={choice}
                            itemOptions={itemOptions}
                            passageOptions={passageOptions}
                            expanded={expanded}
                            hasError={hasError}
                            onToggle={() => rows.toggle(j)}
                            onRemove={() => remove(j)}
                            onOpenPassage={onOpenPassage}
                        />
                        {expanded && (
                            <ChoiceEditor
                                choice={choice}
                                path={choicePath}
                                onChange={(next) =>
                                    onChange(replaceAt(value, j, next))
                                }
                                diag={diag}
                                passageOptions={passageOptions}
                                itemOptions={itemOptions}
                                passageCreator={passageCreator}
                                onOpenPassage={onOpenPassage}
                            />
                        )}
                    </SChoice>
                );
            })}
            <NewChoiceInput
                passageOptions={passageOptions}
                passageCreator={passageCreator}
                onAdd={(choice) => onChange([...value, choice])}
            />
        </FormSection>
    );
};
