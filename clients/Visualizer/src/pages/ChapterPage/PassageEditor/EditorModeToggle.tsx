import EditNoteIcon from '@mui/icons-material/EditNote';
import TuneIcon from '@mui/icons-material/Tune';
import {
    ViewToggle,
    type TViewToggleOption,
} from '../../../components/buttons/ViewToggle';
import type { TEditorMode } from './editorMode';

type TProps = {
    value: TEditorMode;
    onChange: (mode: TEditorMode) => void;
};

const options = (): TViewToggleOption<TEditorMode>[] => [
    {
        value: 'draft',
        icon: EditNoteIcon,
        label: _('Draft'),
        tooltip: _('Draft: description and choices'),
    },
    {
        value: 'full',
        icon: TuneIcon,
        label: _('Full'),
        tooltip: _('Full: every field'),
    },
];

export const EditorModeToggle = ({ value, onChange }: TProps) => (
    <ViewToggle
        options={options()}
        value={value}
        onChange={onChange}
        ariaLabel={_('Editor view')}
    />
);
