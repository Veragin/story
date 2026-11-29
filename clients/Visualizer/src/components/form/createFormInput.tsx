import { memo, type ComponentType, type ReactNode } from 'react';
import type { TInputProps } from '../inputs/inputTypes';
import { FormField } from './FormField';
import { splitFormProps, type TFormInputProps } from './formProps';

type TEmptyValue<C, X> = C | ((props: X) => C);

const isEmptyOf = <C, X>(
    emptyValue: TEmptyValue<C, X>
): emptyValue is (props: X) => C => typeof emptyValue === 'function';

const FORM_ONLY_KEYS = [
    'label',
    'diagnostics',
    'optional',
    'addTooltip',
    'actions',
    'helperText',
    'helperActions',
    'warning',
    'error',
] satisfies (keyof TFormInputProps<unknown>)[];

type TInputExtra<P> = Omit<P, keyof TInputProps<unknown>>;

type TFormInputOptions<V, C, E> = {
    wrap?:
        | false
        | ((
              component: (props: TFormInputProps<V, C> & E) => ReactNode
          ) => ComponentType<TFormInputProps<V, C> & E>);
    inputOverrides?: Partial<E>;
    actions?: (
        props: TFormInputProps<V, C> & E,
        input: (TInputProps<V, C> & E) | null
    ) => ReactNode;
};

// P is only read to find the input's own extra props; W adds props only emptyValue reads, and emptyValue may call hooks
export const createFormInput = <
    P extends object,
    V,
    C extends V,
    W extends object = object,
>(
    Input: ComponentType<P> &
        ComponentType<TInputProps<V, C> & NoInfer<TInputExtra<P> & W>>,
    emptyValue: TEmptyValue<C, NoInfer<TInputExtra<P>> & W>,
    {
        wrap = memo,
        inputOverrides,
        actions,
    }: TFormInputOptions<V, C, NoInfer<TInputExtra<P> & W>> = {}
) => {
    type E = TInputExtra<P> & W;
    const Pure: ComponentType<TInputProps<V, C> & E> = Input;
    const useEmptyValue = isEmptyOf(emptyValue) ? emptyValue : () => emptyValue;
    const FormInput = (props: TFormInputProps<V, C> & E) => {
        const { labelProps, inputProps } = splitFormProps<V, C, E>({
            ...props,
            emptyValue: useEmptyValue(props),
        });
        const input = inputProps && {
            ...props,
            ...inputProps,
            ...inputOverrides,
        };
        // the input gets only its own props; the label ones stay on the field
        if (input)
            for (const key of FORM_ONLY_KEYS)
                Reflect.deleteProperty(input, key);
        const fieldProps = actions
            ? { ...labelProps, actions: actions(props, input) }
            : labelProps;
        return (
            <FormField {...fieldProps}>
                {input && <Pure {...input} />}
            </FormField>
        );
    };
    return wrap ? wrap(FormInput) : FormInput;
};
