import { ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { PASSAGE_TYPES, type TPassageType } from '@story/shared';
import { PASSAGE_TYPE_LABELS } from '../passageTypeLabels';

type TProps = {
    anchorEl: HTMLElement;
    value: TPassageType;
    onChange: (type: TPassageType) => void;
    onClose: () => void;
};

export const PassageTypeMenu = ({
    anchorEl,
    value,
    onChange,
    onClose,
}: TProps) => {
    const pick = (type: TPassageType) => {
        onClose();
        if (type !== value) onChange(type);
    };
    return (
        <Menu open anchorEl={anchorEl} onClose={onClose}>
            {PASSAGE_TYPES.map((type) => (
                <MenuItem
                    key={type}
                    role="menuitemradio"
                    aria-checked={type === value}
                    selected={type === value}
                    onClick={() => pick(type)}
                    data-passage-type={type}
                >
                    <ListItemIcon>
                        {type === value && <CheckIcon fontSize="small" />}
                    </ListItemIcon>
                    <ListItemText primary={PASSAGE_TYPE_LABELS[type]()} />
                </MenuItem>
            ))}
        </Menu>
    );
};
