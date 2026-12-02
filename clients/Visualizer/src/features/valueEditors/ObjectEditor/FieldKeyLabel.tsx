import { styled, Tooltip } from '@mui/material';
import { refToTypeText, type TTypeRef } from '@story/protocol';

type TProps = {
    fieldKey: string;
    type: TTypeRef;
    optional?: boolean;
    description?: string;
    tone: TKeyTone;
};

export type TKeyTone = 'default' | 'warning' | 'error';

export const FieldKeyLabel = ({
    fieldKey,
    type,
    optional,
    description,
    tone,
}: TProps) => (
    <Tooltip
        placement="top-start"
        title={
            <>
                <SSignature>
                    {fieldKey}
                    {optional && '?'}: {refToTypeText(type)}
                </SSignature>
                {description && <SDescription>{description}</SDescription>}
            </>
        }
    >
        <SKey data-tone={tone}>{fieldKey}</SKey>
    </Tooltip>
);

const SKey = styled('span')`
    display: block;
    min-width: 80px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 40px;
    font-family: monospace;
    font-size: ${({ theme }) => theme.typography.small.fontSize};
    color: ${({ theme }) => theme.palette.text.secondary};
    &[data-tone='warning'] {
        color: ${({ theme }) => theme.palette.warning.main};
    }
    &[data-tone='error'] {
        color: ${({ theme }) => theme.palette.error.main};
    }
`;

const SSignature = styled('code')`
    display: block;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
`;

const SDescription = styled('span')`
    display: block;
    margin-top: 2px;
    white-space: pre-wrap;
`;
