import {
    Badge,
    styled,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
} from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';

const ICON_SIZE = 20;
const BUTTON_PADDING_X = 6;
const BORDER_WIDTH = 1;

export const VIEW_TOGGLE_WIDTH =
    ICON_SIZE + 2 * (BUTTON_PADDING_X + BORDER_WIDTH);

export type TViewToggleOption<T extends string> = {
    value: T;
    icon: SvgIconComponent;
    label: string;
    tooltip?: string;
    disabled?: boolean;
    empty?: boolean;
};

type TProps<T extends string> = {
    options: readonly TViewToggleOption<T>[];
    value: T;
    onChange: (value: T) => void;
    ariaLabel: string;
    disabled?: boolean;
    orientation?: 'horizontal' | 'vertical';
};

export const ViewToggle = <T extends string>({
    options,
    value,
    onChange,
    ariaLabel,
    disabled,
    orientation,
}: TProps<T>) => (
    <SGroup
        size="small"
        exclusive
        orientation={orientation}
        value={value}
        disabled={disabled}
        onChange={(_e, next: unknown) => {
            const option = options.find((o) => o.value === next);
            if (option && option.value !== value) onChange(option.value);
        }}
        aria-label={ariaLabel}
    >
        {options.map(
            ({
                value: optionValue,
                icon: Icon,
                label,
                tooltip,
                empty,
                ...option
            }) => (
                <ToggleButton
                    key={optionValue}
                    value={optionValue}
                    aria-label={label}
                    data-action={`show-${optionValue}`}
                    data-empty={empty ? 'true' : undefined}
                    disabled={disabled || option.disabled}
                >
                    <Tooltip title={tooltip ?? label}>
                        {empty === undefined ? (
                            <Icon fontSize="small" />
                        ) : (
                            <SBadge
                                variant="dot"
                                color="warning"
                                invisible={!empty || optionValue === value}
                            >
                                <Icon fontSize="small" />
                            </SBadge>
                        )}
                    </Tooltip>
                </ToggleButton>
            )
        )}
    </SGroup>
);

const SGroup = styled(ToggleButtonGroup)`
    & .MuiToggleButton-root {
        padding: 2px ${BUTTON_PADDING_X}px;
    }
`;

const SBadge = styled(Badge)`
    display: inline-flex;
    & .MuiBadge-dot {
        top: 2px;
        right: 2px;
    }
`;
