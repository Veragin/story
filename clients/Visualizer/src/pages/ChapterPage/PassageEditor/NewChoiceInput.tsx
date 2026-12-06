import { useState, type FocusEvent, type MouseEvent } from 'react';
import { styled } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import EditIcon from '@mui/icons-material/Edit';
import type { TLinkDto } from '@story/protocol';
import { TooltipIconButton } from '../../../components/buttons/TooltipIconButton';
import { FormAutocompleteInput } from '../../../components/form/FormAutocompleteInput';
import { FormTextInput } from '../../../components/form/FormTextInput';
import type { TOption } from '../../../utils/option';
import { isTakenBy, localIdError, localIdFromText } from './passageFromText';
import type { TPassageCreator } from './types';

type TProps = {
    passageOptions: TOption[];
    passageCreator?: TPassageCreator;
    onAdd: (choice: TLinkDto) => void;
};

type TPreview = { customId: string | null };

// a click on a preview button must not blur the field first, or the blur cancels the preview
const keepFocus = (e: MouseEvent) => e.preventDefault();

export const NewChoiceInput = ({
    passageOptions,
    passageCreator,
    onAdd,
}: TProps) => {
    const [text, setText] = useState('');
    const [preview, setPreview] = useState<TPreview | null>(null);
    const [creating, setCreating] = useState(false);
    const suggestions = passageCreator?.characterPassages ?? passageOptions;
    const isTaken = passageCreator ? isTakenBy(passageCreator) : () => false;
    const customId = preview?.customId ?? null;
    const localId = customId?.trim() ?? localIdFromText(text, isTaken) ?? '';
    const idError = preview ? localIdError(localId, isTaken) : null;

    const reset = () => {
        setText('');
        setPreview(null);
    };

    const add = (choice: TLinkDto) => {
        onAdd(choice);
        reset();
    };

    const changeText = (next: string) => {
        setText(next);
        setPreview(null);
    };

    const pick = (passageId: string) => {
        const typed = text.trim();
        const label = suggestions.find((p) => p.id === passageId)?.label;
        add({ text: typed || label || '', passageId });
    };

    const confirm = async () => {
        if (!passageCreator || creating || idError !== null) return;
        const title = text.trim();
        setCreating(true);
        try {
            const created = await passageCreator.create(localId, { title });
            if (created)
                add({
                    text: title,
                    passageId: passageCreator.idPrefix + localId,
                });
        } finally {
            setCreating(false);
        }
    };

    const enter = (typed: string) => {
        const title = typed.trim();
        if (title === '') return;
        if (!passageCreator) add({ text: title, passageId: '' });
        else if (preview) void confirm();
        else setPreview({ customId: null });
    };

    const cancel = () => setPreview(null);

    const cancelOnLeave = (e: FocusEvent<HTMLDivElement>) => {
        const next = e.relatedTarget;
        if (!(next instanceof Node && e.currentTarget.contains(next))) cancel();
    };

    const confirmButton = (
        <TooltipIconButton
            title={_('Create the passage and add the choice')}
            icon={CheckIcon}
            busy={creating}
            disabled={idError !== null}
            data-action="confirm-new-choice"
            onMouseDown={keepFocus}
            onClick={() => void confirm()}
        />
    );

    const idPrefix = passageCreator?.idPrefix ?? '';
    const showPreview = preview !== null && customId === null;

    return (
        <SRoot data-new-choice onBlur={cancelOnLeave}>
            <FormAutocompleteInput
                label={_('New choice')}
                placeholder={_('What can the player do?')}
                value={text}
                onChange={(next = '') => changeText(next)}
                options={suggestions}
                freeSolo
                onPick={pick}
                onEnter={enter}
                onEscape={preview ? cancel : undefined}
                dataField="new-choice"
                helperText={
                    showPreview
                        ? _('→ creates %s', idPrefix + localId)
                        : undefined
                }
                error={showPreview ? idError : null}
                helperActions={
                    showPreview && (
                        <>
                            <TooltipIconButton
                                title={_('Edit id')}
                                icon={EditIcon}
                                data-action="edit-new-choice-id"
                                onMouseDown={keepFocus}
                                onClick={() =>
                                    setPreview({ customId: localId })
                                }
                            />
                            {confirmButton}
                        </>
                    )
                }
            />
            {customId !== null && (
                <FormTextInput
                    label={_('Id')}
                    value={customId}
                    onChange={(next = '') => setPreview({ customId: next })}
                    startAdornment={idPrefix || undefined}
                    spellCheck={false}
                    autoFocus
                    onEnter={() => void confirm()}
                    onEscape={cancel}
                    error={idError}
                    actions={confirmButton}
                    dataField="new-choice-id"
                />
            )}
        </SRoot>
    );
};

const SRoot = styled('div')`
    display: flex;
    flex-direction: column;
`;
