// @vitest-environment jsdom
import '@story/shared';
import { act, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TWriteResult } from '../../../core/http/writeResult';
import { get, mount, typeInto, unmount } from '../../../test-utils/dom';
import { FormTextInput } from '../../form/FormTextInput';
import { CreateDialog } from '../CreateDialog';
import { useCreateForm } from '../useCreateForm';
import { idProblemMessage, type TIdFieldProblem } from '../idMessages';

type TProbeProps = {
    submit: (id: string) => Promise<TWriteResult<string>>;
    onCreated?: (id: string) => void;
    taken?: string[];
    optional?: boolean;
    describeFailure?: () => string;
};

const Probe = ({
    submit,
    onCreated = () => {},
    taken = [],
    optional,
    describeFailure,
}: TProbeProps) => {
    const [id, setId] = useState('');
    const form = useCreateForm({
        id: {
            value: id,
            isTaken: (candidate) => taken.includes(candidate),
            optional,
        },
        submit: () => submit(id),
        onCreated,
        describeFailure,
    });
    return (
        <CreateDialog form={form} title="New thing" onClose={() => {}}>
            <FormTextInput
                label="Id"
                value={id}
                onChange={(next = '') => setId(next)}
                error={form.idError}
                dataField="id"
            />
        </CreateDialog>
    );
};

const idInput = () => get<HTMLInputElement>('input[data-field="id"]');
const createButton = () =>
    get<HTMLButtonElement>('[role=dialog] button[type=submit]');
const dialogText = () => get('[role=dialog]').textContent ?? '';
const submit = () =>
    act(async () => {
        createButton().click();
        await Promise.resolve();
    });

const ok = (id: string): Promise<TWriteResult<string>> =>
    Promise.resolve({ status: 'ok', value: id });

describe('CreateDialog', () => {
    afterEach(unmount);

    const INVALID_IDS: [string, TIdFieldProblem][] = [
        ['Hero', 'format'],
        ['my-x', 'dash'],
    ];

    it.each(INVALID_IDS)('explains why %j is not an id', (id, problem) => {
        mount(<Probe submit={ok} />);
        typeInto(idInput(), id);
        expect(dialogText()).toContain(idProblemMessage(problem));
    });

    it('says "Required" only after a submit, then disables Create until the id is fixed', async () => {
        const created = vi.fn();
        mount(<Probe submit={ok} onCreated={created} />);
        expect(dialogText()).not.toContain(idProblemMessage('required'));
        expect(createButton().disabled).toBe(false);

        await submit();
        expect(dialogText()).toContain(idProblemMessage('required'));
        expect(createButton().disabled).toBe(true);
        expect(created).not.toHaveBeenCalled();

        typeInto(idInput(), 'hero');
        expect(createButton().disabled).toBe(false);
        await submit();
        expect(created).toHaveBeenCalledWith('hero');
    });

    it('accepts an empty optional id', async () => {
        const created = vi.fn();
        mount(<Probe submit={ok} onCreated={created} optional />);
        await submit();
        expect(created).toHaveBeenCalledWith('');
    });

    it('marks an id taken locally or by the server with one message', async () => {
        const created = vi.fn();
        mount(
            <Probe
                submit={() =>
                    Promise.resolve({ status: 'exists', message: '' })
                }
                onCreated={created}
                taken={['annie']}
            />
        );
        typeInto(idInput(), 'annie');
        expect(dialogText()).toContain(idProblemMessage('taken'));

        typeInto(idInput(), 'thomas');
        expect(dialogText()).not.toContain(idProblemMessage('taken'));
        await submit();
        expect(dialogText()).toContain(idProblemMessage('taken'));
        expect(createButton().disabled).toBe(true);
        expect(created).not.toHaveBeenCalled();
    });

    it('shows other failures in the dialog', async () => {
        mount(
            <Probe
                submit={() =>
                    Promise.resolve({ status: 'error', message: 'disk full' })
                }
            />
        );
        typeInto(idInput(), 'hero');
        await submit();
        expect(dialogText()).toContain('disk full');
        expect(createButton().disabled).toBe(false);
    });

    it('lets the caller describe a failure', async () => {
        mount(
            <Probe
                submit={() =>
                    Promise.resolve({ status: 'invalid', diagnostics: [] })
                }
                describeFailure={() => 'not a valid thing'}
            />
        );
        typeInto(idInput(), 'hero');
        await submit();
        expect(dialogText()).toContain('not a valid thing');
    });
});
