import { observer } from 'mobx-react-lite';
import { isCode } from '@story/protocol';
import { DraftChoices } from './DraftChoices';
import { DraftRedirects } from './DraftRedirects';
import { FinishTargetField } from './FinishTargetField';
import { FullModeHint } from './FullModeHint';
import { NextPassageField } from './NextPassageField';
import type { TFieldsProps } from './types';

type TProps = Omit<TFieldsProps, 'itemOptions' | 'preamble'> & {
    onShowFull: () => void;
};

export const DraftTargets = observer(
    ({
        draft,
        edit,
        diag,
        passageOptions,
        passageCreator,
        onOpenPassage,
        finishOptions,
        onShowFull,
    }: TProps) => {
        switch (draft.type) {
            case 'screen':
                return isCode(draft.body) ? (
                    <FullModeHint
                        message={_('The body is code.')}
                        onShowFull={onShowFull}
                    />
                ) : (
                    <DraftChoices
                        items={draft.body}
                        onChange={(body) =>
                            edit((d) => d.type === 'screen' && (d.body = body))
                        }
                        diag={diag}
                        passageOptions={passageOptions}
                        passageCreator={passageCreator}
                        onOpenPassage={onOpenPassage}
                        onShowFull={onShowFull}
                    />
                );
            case 'redirect':
                return isCode(draft.body) ? (
                    <FullModeHint
                        message={_('The redirects are code.')}
                        onShowFull={onShowFull}
                    />
                ) : (
                    <DraftRedirects
                        items={draft.body}
                        onChange={(body) =>
                            edit(
                                (d) => d.type === 'redirect' && (d.body = body)
                            )
                        }
                        diag={diag}
                        passageOptions={passageOptions}
                        onOpenPassage={onOpenPassage}
                    />
                );
            case 'linear':
            case 'start':
                return (
                    <NextPassageField
                        draft={draft}
                        edit={edit}
                        diag={diag}
                        passageOptions={passageOptions}
                        onOpenPassage={onOpenPassage}
                    />
                );
            case 'finish':
                return (
                    <FinishTargetField
                        draft={draft}
                        edit={edit}
                        diag={diag}
                        finishOptions={finishOptions}
                    />
                );
        }
    }
);
