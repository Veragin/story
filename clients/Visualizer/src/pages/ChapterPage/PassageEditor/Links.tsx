import { isCode, type TLinkDto, type TMaybeCode } from '@story/protocol';
import { CodeBlock } from './CodeBlock';
import { DiagnosticsList } from '../../../features/resourceEditor/DiagnosticsList';
import { FormSection } from '../../../components/form/FormSection';
import { LinkEditor } from './LinkEditor';
import { linkHasDiagnostics } from './linkSummary';
import { LinkSummary } from './LinkSummary';
import { replaceAt } from './listUtils';
import { SAddButton, SLink } from './styles';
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

export const Links = ({
    value,
    onChange,
    path,
    diag,
    passageOptions,
    itemOptions,
    passageCreator,
}: TProps) => {
    const rows = useExpandedRows<number>();
    if (value === undefined) {
        return (
            <SAddButton
                label={_('Links')}
                tone="inherit"
                onClick={() => onChange([])}
            />
        );
    }
    if (isCode(value)) {
        return (
            <FormSection title={_('Links (code)')}>
                <CodeBlock
                    code={value.code}
                    onChange={(code) => onChange({ code })}
                    diagnostics={diag(path)}
                    ariaLabel={_('Links code')}
                />
            </FormSection>
        );
    }
    const add = () => {
        rows.expand(value.length);
        onChange([...value, { text: '', passageId: '' }]);
    };
    const remove = (j: number) => {
        rows.remap(indexAfterRemoving(j));
        onChange(value.filter((_x, k) => k !== j));
    };
    return (
        <FormSection title={_('Links')}>
            <DiagnosticsList diagnostics={diag(path)} />
            {value.map((link, j) => {
                const linkPath = `${path}.${j}`;
                const hasError = linkHasDiagnostics(diag, linkPath);
                const expanded = hasError || rows.isOpen(j);
                return (
                    <SLink
                        key={j}
                        data-expanded={expanded ? 'true' : undefined}
                    >
                        <LinkSummary
                            link={link}
                            itemOptions={itemOptions}
                            expanded={expanded}
                            hasError={hasError}
                            onToggle={() => rows.toggle(j)}
                            onRemove={() => remove(j)}
                        />
                        {expanded && (
                            <LinkEditor
                                link={link}
                                path={linkPath}
                                onChange={(next) =>
                                    onChange(replaceAt(value, j, next))
                                }
                                diag={diag}
                                passageOptions={passageOptions}
                                itemOptions={itemOptions}
                                passageCreator={passageCreator}
                            />
                        )}
                    </SLink>
                );
            })}
            <SAddButton
                label={_('Add link')}
                data-action="add-link"
                tone="inherit"
                onClick={add}
            />
        </FormSection>
    );
};
