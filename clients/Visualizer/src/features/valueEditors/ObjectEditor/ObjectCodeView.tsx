import type { TFieldDesc } from '@story/protocol';
import { CodeTextArea } from '../../../components/code/CodeTextArea';
import { FieldDiagnostics } from '../../../components/form/FieldDiagnostics';
import { useTypeContext } from '../../../domain/structure/structureContext';
import {
    issueText,
    validateObjectSource,
} from '../../../domain/values/objectValidation';

type TProps = {
    code: string;
    onChange: (code: string) => void;
    fields?: readonly TFieldDesc[];
    allowCustomFields: boolean;
    hasError?: boolean;
    disabled?: boolean;
    ariaLabel: string;
};

export const ObjectCodeView = ({
    code,
    onChange,
    fields,
    allowCustomFields,
    hasError,
    disabled,
    ariaLabel,
}: TProps) => {
    const context = useTypeContext();
    const { parse, issues } = validateObjectSource(code, {
        fields,
        allowCustomFields,
        context,
    });
    const messages = parse.ok ? issues.map(issueText) : [parse.error];
    return (
        <>
            <CodeTextArea
                value={code}
                onChange={onChange}
                minRows={3}
                hasError={hasError || messages.length > 0}
                disabled={disabled}
                ariaLabel={_('%s code', ariaLabel)}
            />
            <FieldDiagnostics messages={messages} />
        </>
    );
};
