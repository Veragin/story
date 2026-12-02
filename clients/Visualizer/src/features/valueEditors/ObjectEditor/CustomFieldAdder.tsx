import { useState } from 'react';
import type { TTypeRef } from '@story/protocol';
import { AddButton } from '../../../components/buttons/AddButton';
import { AddFieldRow } from './AddFieldRow';

type TProps = {
    existingKeys: readonly string[];
    onAdd: (key: string, type: TTypeRef) => void;
    disabled?: boolean;
};

export const CustomFieldAdder = ({ existingKeys, onAdd, disabled }: TProps) => {
    const [adding, setAdding] = useState(false);
    return adding ? (
        <AddFieldRow
            existingKeys={existingKeys}
            onAdd={onAdd}
            onClose={() => setAdding(false)}
            disabled={disabled}
        />
    ) : (
        <div>
            <AddButton
                label={_('field')}
                tone="inherit"
                disabled={disabled}
                data-action="show-add-field"
                onClick={() => setAdding(true)}
            />
        </div>
    );
};
