import { useState } from 'react';
import { styled, TextField } from '@mui/material';
import CodeIcon from '@mui/icons-material/Code';
import NotesIcon from '@mui/icons-material/Notes';
import type { TFunctionDto } from '@story/protocol';
import { CodeTextArea } from '../../components/code/CodeTextArea';
import type { TInputProps } from '../../components/inputs/inputTypes';
import { useBulletList } from '../../components/inputs/useBulletList';
import { ViewToggle } from '../../components/buttons/ViewToggle';
import { withDescription } from '../../domain/values/withDescription';
import { InlineRow } from '../../components/layout/InlineRow';

type TProps = TInputProps<TFunctionDto> & {
    placeholder?: string;
};

type TView = 'code' | 'description';

export const FunctionEditor = ({
    value,
    onChange,
    placeholder,
    hasError,
    disabled,
    ariaLabel,
    dataField,
}: TProps) => {
    const [view, setView] = useState<TView>(() =>
        value.description ? 'description' : 'code'
    );
    const noCode = value.code.trim() === '';
    const noDescription = !value.description;
    const onDescriptionKey = useBulletList((description) =>
        onChange(withDescription(value, description))
    );

    return (
        <SRow data-view={view} data-field={dataField}>
            <div>
                {view === 'code' ? (
                    <CodeTextArea
                        value={value.code}
                        onChange={(code) => onChange({ ...value, code })}
                        hasError={hasError}
                        disabled={disabled}
                        ariaLabel={_('%s code', ariaLabel)}
                    />
                ) : (
                    <TextField
                        size="small"
                        fullWidth
                        multiline
                        minRows={2}
                        value={value.description ?? ''}
                        error={hasError}
                        disabled={disabled}
                        placeholder={placeholder}
                        slotProps={{
                            htmlInput: {
                                'aria-label': _('%s description', ariaLabel),
                                'data-field': 'function-description',
                            },
                        }}
                        onChange={(e) =>
                            onChange(withDescription(value, e.target.value))
                        }
                        onKeyDown={onDescriptionKey}
                    />
                )}
            </div>
            <ViewToggle
                orientation="vertical"
                options={[
                    {
                        value: 'code',
                        icon: CodeIcon,
                        label: _('Code'),
                        tooltip: noCode ? _('Code (empty)') : undefined,
                        empty: noCode,
                    },
                    {
                        value: 'description',
                        icon: NotesIcon,
                        label: _('Description'),
                        tooltip: noDescription
                            ? _('Description (none yet)')
                            : undefined,
                        empty: noDescription,
                    },
                ]}
                value={view}
                onChange={setView}
                ariaLabel={_('%s view', ariaLabel)}
            />
        </SRow>
    );
};

const SRow = styled(InlineRow)`
    width: 100%;
`;
