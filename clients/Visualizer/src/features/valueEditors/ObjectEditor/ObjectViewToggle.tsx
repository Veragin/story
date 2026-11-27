import { useRef } from 'react';
import CodeIcon from '@mui/icons-material/Code';
import ViewListIcon from '@mui/icons-material/ViewList';
import {
    code,
    isCode,
    type TMaybeCode,
    type TValueRecord,
} from '@story/protocol';
import { valueToSource } from '../../../domain/values/valueSource';
import { ViewToggle } from '../../../components/buttons/ViewToggle';
import {
    parseObjectSource,
    type TObjectParse,
} from '../../../domain/values/objectValidation';

export type TObjectViewToggleProps = {
    value: TMaybeCode<TValueRecord>;
    onChange: (value: TMaybeCode<TValueRecord>) => void;
    disabled?: boolean;
    ariaLabel: string;
};

type TView = 'inputs' | 'code';

export const ObjectViewToggle = ({
    value,
    onChange,
    disabled,
    ariaLabel,
}: TObjectViewToggleProps) => {
    // the round trip keeps the exact values (e.g. key order, `-0`) when the code is unchanged
    const remembered = useRef<{ code: string; record: TValueRecord } | null>(
        null
    );
    const view: TView = isCode(value) ? 'code' : 'inputs';

    const restore = (): TObjectParse | null => {
        if (!isCode(value)) return null;
        if (remembered.current?.code === value.code)
            return { ok: true, value: remembered.current.record };
        return parseObjectSource(value.code);
    };
    const back = restore();
    const blocked = back && !back.ok ? back.error : null;

    const select = (next: TView) => {
        if (next === 'inputs') {
            if (back?.ok) onChange(back.value);
            return;
        }
        if (isCode(value)) return;
        const source = valueToSource(value);
        remembered.current = { code: source, record: value };
        onChange(code(source));
    };

    return (
        <ViewToggle
            options={[
                {
                    value: 'inputs',
                    icon: ViewListIcon,
                    label: _('Inputs'),
                    tooltip:
                        blocked === null
                            ? undefined
                            : _('Cannot show as inputs: %s', blocked),
                    disabled: blocked !== null,
                },
                { value: 'code', icon: CodeIcon, label: _('Code') },
            ]}
            value={view}
            onChange={select}
            disabled={disabled}
            ariaLabel={_('%s view', ariaLabel)}
        />
    );
};
