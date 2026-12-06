import type { ReactNode } from 'react';
import { Chip, InputBase, styled } from '@mui/material';

type TVariant = 'sidebar' | 'editor';

type TTitle =
    | { title: ReactNode; onTitleChange?: undefined }
    | {
          title: string;
          onTitleChange: (title: string) => void;
          placeholder?: string;
          disabled?: boolean;
          dataField?: string;
      };

type TProps = TTitle & {
    variant: TVariant;
    chip?: string;
    chipTitle?: string;
    onChipClick?: (anchor: HTMLElement) => void;
};

export const TitleWithChip = (props: TProps) => {
    const { chip, chipTitle, onChipClick, variant } = props;
    return (
        <>
            {props.onTitleChange ? (
                <SInput
                    value={props.title}
                    onChange={(e) => props.onTitleChange(e.target.value)}
                    placeholder={props.placeholder}
                    disabled={props.disabled}
                    fullWidth
                    data-variant={variant}
                    inputProps={{
                        'aria-label': _('Title'),
                        'data-field': props.dataField,
                    }}
                />
            ) : (
                <STitle data-variant={variant}>{props.title}</STitle>
            )}
            {chip && (
                <SChip
                    size="small"
                    label={chip}
                    title={chipTitle}
                    data-variant={variant}
                    aria-haspopup={onChipClick ? 'menu' : undefined}
                    onClick={
                        onChipClick
                            ? (e) => onChipClick(e.currentTarget)
                            : undefined
                    }
                />
            )}
        </>
    );
};

const STitle = styled('h2')`
    margin: 0;
    word-break: break-word;
    font-size: ${({ theme }) => theme.typography.h6.fontSize};
    font-weight: 600;

    &[data-variant='sidebar'] {
        flex: 1;
        min-width: 0;
        line-height: 1.3;
    }
`;

const SInput = styled(InputBase)`
    font-size: ${({ theme }) => theme.typography.h6.fontSize};
    font-weight: 600;

    &[data-variant='sidebar'] {
        flex: 1;
        min-width: 0;
        line-height: 1.3;
    }

    & input {
        padding: 0;
        height: auto;
        border-radius: ${({ theme }) => theme.shape.borderRadius}px;
    }

    &:hover input {
        background: ${({ theme }) => theme.palette.action.hover};
    }
`;

const SChip = styled(Chip)`
    &[data-variant='sidebar'] {
        flex-shrink: 0;
    }
`;
