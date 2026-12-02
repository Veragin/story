import { useRef, useState } from 'react';
import { AutocompleteInput } from '../../../components/inputs/AutocompleteInput';
import { FieldDiagnostics } from '../../../components/form/FieldDiagnostics';
import { errorMessage } from '../../../core/http/errorMessage';
import { idFromTitle } from '../../../utils/idFromTitle';
import type { TOption } from '../../../utils/option';
import type { TNewChapter } from './childChapterTypes';

type TProps = {
    options: readonly TOption[];
    isTaken: (chapterId: string) => boolean;
    disabled?: boolean;
    onLink: (chapterId: string) => void;
    onCreate?: (chapter: TNewChapter) => Promise<void>;
};

export const AddChildChapter = ({
    options,
    isTaken,
    disabled,
    onLink,
    onCreate,
}: TProps) => {
    const [round, setRound] = useState(0);
    const [error, setError] = useState<string | null>(null);
    // the create callback gets only the id: remember which title it came from
    const titles = useRef(new Map<string, string>());

    const reset = () => {
        titles.current.clear();
        setRound((r) => r + 1);
    };
    const link = (chapterId: string) => {
        setError(null);
        onLink(chapterId);
        reset();
    };
    const createOption = onCreate && {
        createFirst: true,
        createIdOf: (input: string) => {
            const chapterId = idFromTitle(input, 'chapter');
            if (isTaken(chapterId)) return null;
            titles.current.set(chapterId, input.trim());
            return chapterId;
        },
        createLabel: (chapterId: string) => _('+ %s', chapterId),
        onCreateOption: async (chapterId: string) => {
            setError(null);
            try {
                await onCreate({
                    chapterId,
                    title: titles.current.get(chapterId) ?? chapterId,
                });
                reset();
            } catch (e) {
                setError(errorMessage(e));
            }
            // already linked by onCreate; true would link it a second time
            return false;
        },
    };

    return (
        <div data-action="add-child">
            <AutocompleteInput
                key={round}
                value=""
                onChange={link}
                options={options}
                placeholder={
                    onCreate
                        ? _('Link chapter… (search, or type a title to create)')
                        : _('Link chapter…')
                }
                disabled={disabled}
                ariaLabel={_('Link chapter')}
                dataField="children.add"
                {...createOption}
            />
            <FieldDiagnostics messages={error === null ? [] : [error]} />
        </div>
    );
};
