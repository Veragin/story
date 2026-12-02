import { observer } from 'mobx-react-lite';
import { styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import {
    isCode,
    type TChapterChildDto,
    type TDiagnosticDto,
    type TMaybeCode,
} from '@story/protocol';
import { FieldDiagnostics } from '../../../components/form/FieldDiagnostics';
import { FormSection } from '../../../components/form/FormSection';
import type { TDiagnosticsOf } from '../../../components/inputs/inputTypes';
import {
    useStructureContext,
    withoutRefOption,
} from '../../../domain/structure/structureContext';
import {
    isArrayOf,
    isTextRecord,
    parseAs,
} from '../../../domain/values/valueSource';
import {
    indexAfterRemoving,
    useExpandedRows,
} from '../../../components/list/useExpandedRows';
import { CodeValue } from '../../valueEditors/maybeCode/CodeValue';
import { AddChildChapter } from './AddChildChapter';
import { ChildChapterRow } from './ChildChapterRow';
import type { TNewChapter } from './childChapterTypes';

type TProps = {
    chapterId: string;
    value: TMaybeCode<TChapterChildDto[]>;
    onChange: (value: TMaybeCode<TChapterChildDto[]>) => void;
    diagnostics: readonly TDiagnosticDto[];
    diagnosticsOf: TDiagnosticsOf;
    disabled?: boolean;
    onOpenChapter?: (chapterId: string) => void;
    onCreateChapter?: (chapter: TNewChapter) => Promise<void>;
};

const CHAPTER_REF = 'TChapter';

const parseChildren = parseAs(
    isArrayOf(isTextRecord(['chapterId', 'condition']))
);

export const ChildChapters = observer(
    ({
        chapterId,
        value,
        onChange,
        diagnostics,
        diagnosticsOf,
        disabled,
        onOpenChapter,
        onCreateChapter,
    }: TProps) => {
        const structure = useStructureContext();
        const rows = useExpandedRows<number>();
        const label = _('Child chapters');

        if (isCode(value)) {
            return (
                <FormSection title={label}>
                    <CodeValue
                        code={value.code}
                        parse={parseChildren}
                        fallback={[]}
                        convertLabel={_('Convert to list')}
                        onChange={onChange}
                        hasError={diagnostics.length > 0}
                        disabled={disabled}
                        ariaLabel={label}
                    />
                    <FieldDiagnostics diagnostics={diagnostics} />
                </FormSection>
            );
        }

        const chapters = structure.refOptions(CHAPTER_REF);
        const titles = new Map(
            chapters.map((option) => [option.id, option.label || option.id])
        );
        const linked = new Set(
            value.flatMap((child) =>
                isCode(child.chapterId) ? [] : [child.chapterId]
            )
        );
        const linkable = withoutRefOption(structure, CHAPTER_REF, chapterId)
            .refOptions(CHAPTER_REF)
            .filter((option) => !linked.has(option.id));
        const isTaken = (id: string) => id === chapterId || titles.has(id);

        const link = (id: string) => {
            rows.expand(value.length);
            onChange([...value, { chapterId: id, condition: '' }]);
        };
        const create = onCreateChapter
            ? async (chapter: TNewChapter) => {
                  const index = value.length;
                  await onCreateChapter(chapter);
                  rows.expand(index);
              }
            : undefined;
        const remove = (j: number) => {
            rows.remap(indexAfterRemoving(j));
            onChange(value.filter((_x, k) => k !== j));
        };

        return (
            <FormSection title={label}>
                <SList data-field="children">
                    {value.map((child, j) => {
                        const rowDiagnostics = [
                            ...diagnosticsOf(String(j)),
                            ...diagnosticsOf(`${j}.chapterId`),
                        ];
                        const conditionDiagnostics = diagnosticsOf(
                            `${j}.condition`
                        );
                        const hasError =
                            rowDiagnostics.length > 0 ||
                            conditionDiagnostics.length > 0;
                        const id = isCode(child.chapterId)
                            ? null
                            : child.chapterId;
                        return (
                            <ChildChapterRow
                                key={j}
                                child={child}
                                title={id === null ? undefined : titles.get(id)}
                                path={`children.${j}`}
                                expanded={hasError || rows.isOpen(j)}
                                hasError={hasError}
                                diagnostics={rowDiagnostics}
                                conditionDiagnostics={conditionDiagnostics}
                                disabled={disabled}
                                onToggle={() => rows.toggle(j)}
                                onRemove={() => remove(j)}
                                onChange={(next) =>
                                    onChange(
                                        value.map((c, k) =>
                                            k === j ? next : c
                                        )
                                    )
                                }
                                onOpen={
                                    onOpenChapter &&
                                    id !== null &&
                                    titles.has(id)
                                        ? () => onOpenChapter(id)
                                        : undefined
                                }
                            />
                        );
                    })}
                    <AddChildChapter
                        options={linkable}
                        isTaken={isTaken}
                        disabled={disabled}
                        onLink={link}
                        onCreate={create}
                    />
                </SList>
                <FieldDiagnostics diagnostics={diagnostics} />
            </FormSection>
        );
    }
);

const SList = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(0.5)};
`;
