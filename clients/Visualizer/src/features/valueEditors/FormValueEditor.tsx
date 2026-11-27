import type { ComponentProps } from 'react';
import { observer } from 'mobx-react-lite';
import { isValueRecord, typeDefault, type TTypeRef } from '@story/protocol';
import { createFormInput } from '../../components/form/createFormInput';
import { useTypeContext } from '../../domain/structure/structureContext';
import { toMaybeCode } from '../../domain/values/valueSource';
import { ActionsWithViewToggle } from './ObjectEditor/ActionsWithViewToggle';
import { ValueEditor } from './ValueEditor';

const useTypeDefault = ({ type }: { type: TTypeRef }) =>
    typeDefault(type, useTypeContext());

export const FormValueEditor = createFormInput(
    // read at render: ValueEditor imports this file through ObjectFieldsView
    (props: ComponentProps<typeof ValueEditor>) => <ValueEditor {...props} />,
    useTypeDefault,
    {
        wrap: observer,
        inputOverrides: { hideViewToggle: true },
        actions: ({ actions, type }, input) => (
            <ActionsWithViewToggle
                actions={actions}
                toggle={
                    input && type.t === 'object'
                        ? {
                              ...input,
                              value: toMaybeCode(input.value, isValueRecord),
                          }
                        : null
                }
            />
        ),
    }
);
