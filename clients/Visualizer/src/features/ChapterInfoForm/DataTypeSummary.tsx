import { Button, Chip, styled, Typography } from '@mui/material';
import { spacingCss } from '@story/ui';
import type { TDataTypeDto, TDiagnosticDto } from '@story/protocol';
import { AddButton } from '../../components/buttons/AddButton';
import { fieldCountText } from '../../utils/countText';

type TProps = {
    value: TDataTypeDto | undefined;
    diagnostics: readonly TDiagnosticDto[];
    onEdit: () => void;
    disabled?: boolean;
};

const errorCountText = (count: number) =>
    count === 1 ? _('1 error') : _('%d errors', count);

export const DataTypeSummary = ({
    value,
    diagnostics,
    onEdit,
    disabled,
}: TProps) => {
    const hasError = diagnostics.length > 0;
    return (
        <SRow data-data-type-summary data-error={hasError || undefined}>
            {value && (
                <SName color={hasError ? 'error' : 'text.primary'}>
                    {value.name}
                    {value.fields &&
                        ` · ${fieldCountText(value.fields.length)}`}
                </SName>
            )}
            {hasError && (
                <Chip
                    size="small"
                    color="error"
                    label={errorCountText(diagnostics.length)}
                    data-diagnostics-count={diagnostics.length}
                />
            )}
            {value ? (
                <SEdit
                    size="small"
                    disabled={disabled}
                    onClick={onEdit}
                    data-action="edit-data-type"
                >
                    {_('Edit…')}
                </SEdit>
            ) : (
                <SAdd
                    label={_('Add data type')}
                    disabled={disabled}
                    onClick={onEdit}
                    data-action="edit-data-type"
                />
            )}
        </SRow>
    );
};

const SRow = styled('div')`
    flex: 1;
    display: flex;
    align-items: center;
    gap: ${spacingCss(1)};
    min-width: 0;
`;

const SName = styled(Typography)`
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
`;

const SEdit = styled(Button)`
    margin-left: auto;
    flex-shrink: 0;
`;

const SAdd = styled(AddButton)`
    margin-left: auto;
`;
