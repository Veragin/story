import type { ReactNode } from 'react';
import {
    ObjectViewToggle,
    type TObjectViewToggleProps,
} from './ObjectViewToggle';

type TProps = {
    actions: ReactNode;
    toggle: TObjectViewToggleProps | null;
};

export const ActionsWithViewToggle = ({ actions, toggle }: TProps) => (
    <>
        {actions}
        {toggle && <ObjectViewToggle {...toggle} />}
    </>
);
