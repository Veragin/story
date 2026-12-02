import { observer } from 'mobx-react-lite';
import { styled } from '@mui/material';
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { FormFields } from '../../components/form/FormFields';
import { FormSection } from '../../components/form/FormSection';
import { FieldDiagnostics } from '../../components/form/FieldDiagnostics';
import { InlineRow } from '../../components/layout/InlineRow';
import { ObjectEditor } from '../valueEditors/ObjectEditor/ObjectEditor';
import { ObjectViewToggle } from '../valueEditors/ObjectEditor/ObjectViewToggle';
import { FormMaybeCodeTimeRangeInput } from '../valueEditors/maybeCode/FormMaybeCodeTimeRangeInput';
import { DescriptionInput } from '../../components/inputs/DescriptionInput';
import {
    noDiagnosticsOf,
    nestedDiagnostics,
    type TDiagnosticsOf,
} from '../../components/inputs/inputTypes';
import type { TChapterInfoValue } from './chapterInfo';
import { ChapterLocationField } from './ChapterLocationField';
import { DataTypeSummary } from './DataTypeSummary';
import { ChildChapters } from './ChildChapters/ChildChapters';
import type { TNewChapter } from './ChildChapters/childChapterTypes';

type TChapterInfoFormProps = {
    chapterId: string;
    value: TChapterInfoValue;
    onChange: (value: TChapterInfoValue) => void;
    diagnostics?: TDiagnosticsOf;
    disabled?: boolean;
    parents?: ReactNode;
    onOpenChapter?: (chapterId: string) => void;
    onCreateChapter?: (chapter: TNewChapter) => Promise<void>;
    onEditDataType: () => void;
};

export const ChapterInfoForm = observer(
    ({
        chapterId,
        value,
        onChange,
        diagnostics = noDiagnosticsOf,
        disabled,
        parents,
        onOpenChapter,
        onCreateChapter,
        onEditDataType,
    }: TChapterInfoFormProps) => {
        // handlers read the latest props, so they stay stable and unchanged sections skip re-rendering
        const latest = useRef({ value, onChange });
        latest.current = { value, onChange };

        const handlers = useMemo(() => {
            const setter =
                <K extends keyof TChapterInfoValue>(key: K) =>
                (next: TChapterInfoValue[K] | undefined) => {
                    const { value: current, onChange: change } = latest.current;
                    if (next !== undefined) change({ ...current, [key]: next });
                };
            return {
                docComment: setter('docComment'),
                location: setter('location'),
                timeRange: setter('timeRange'),
                children: setter('children'),
                init: setter('init'),
            };
        }, []);

        const rangeDiagnostics = diagnostics('timeRange');
        const startDiagnostics = diagnostics('timeRange.start');
        const endDiagnostics = diagnostics('timeRange.end');
        const timeRangeDiagnostics = useMemo(
            () => [...rangeDiagnostics, ...startDiagnostics, ...endDiagnostics],
            [rangeDiagnostics, startDiagnostics, endDiagnostics]
        );
        const timeRangeEndHasError = useCallback(
            (end: string) => diagnostics(`timeRange.${end}`).length > 0,
            [diagnostics]
        );
        const childrenDiagnosticsOf = useMemo(
            () => nestedDiagnostics(diagnostics, 'children'),
            [diagnostics]
        );
        const initDiagnosticsOf = useMemo(
            () => nestedDiagnostics(diagnostics, 'init'),
            [diagnostics]
        );
        const fields = value.dataType?.fields;
        const initDiagnostics = diagnostics('init');
        const initLabel = _('Initial data');

        return (
            <FormFields>
                <DescriptionInput
                    value={value.docComment ?? ''}
                    onChange={handlers.docComment}
                    disabled={disabled}
                    minRows={6}
                />
                <SWrapRow>
                    <ChapterLocationField
                        value={value.location}
                        onChange={handlers.location}
                        diagnostics={diagnostics('location')}
                        disabled={disabled}
                    />
                    <FormMaybeCodeTimeRangeInput
                        label={_('Time range')}
                        helperText={_('day.month. hour:minute')}
                        value={value.timeRange}
                        onChange={handlers.timeRange}
                        endHasError={timeRangeEndHasError}
                        diagnostics={timeRangeDiagnostics}
                        disabled={disabled}
                        dataField="timeRange"
                    />
                </SWrapRow>
                {parents}
                <ChildChapters
                    chapterId={chapterId}
                    value={value.children}
                    onChange={handlers.children}
                    diagnostics={diagnostics('children')}
                    diagnosticsOf={childrenDiagnosticsOf}
                    disabled={disabled}
                    onOpenChapter={onOpenChapter}
                    onCreateChapter={onCreateChapter}
                />
                <FormSection
                    title={initLabel}
                    actions={
                        <ObjectViewToggle
                            value={value.init}
                            onChange={handlers.init}
                            disabled={disabled}
                            ariaLabel={initLabel}
                        />
                    }
                >
                    <ObjectEditor
                        value={value.init}
                        onChange={handlers.init}
                        fields={fields}
                        // without a known data type the keys are free, typed by their values
                        allowCustomFields={!fields}
                        hasError={initDiagnostics.length > 0}
                        diagnosticsOf={initDiagnosticsOf}
                        hideViewToggle
                        disabled={disabled}
                        ariaLabel={initLabel}
                        dataField="init"
                    />
                    <FieldDiagnostics diagnostics={initDiagnostics} />
                </FormSection>
                <FormSection
                    title={_('Data type')}
                    actions={
                        <DataTypeSummary
                            value={value.dataType}
                            diagnostics={diagnostics('dataType')}
                            onEdit={onEditDataType}
                            disabled={disabled}
                        />
                    }
                />
            </FormFields>
        );
    }
);

const SWrapRow = styled(InlineRow)`
    flex-wrap: wrap;
    & > :first-child {
        flex: 1 1 180px;
    }
    & > :last-child {
        flex: 1 1 280px;
        min-width: 0;
    }
`;
