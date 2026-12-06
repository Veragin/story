import { observer } from 'mobx-react-lite';
import type { TFinishPassageDto } from '@story/protocol';
import { ExecuteField } from './ExecuteField';
import { FinishTargetField } from './FinishTargetField';
import type { TFieldsProps } from './types';

export const FinishFields = observer(
    ({
        draft,
        edit,
        diag,
        finishOptions,
        preamble,
    }: TFieldsProps<TFinishPassageDto>) => (
        <>
            <ExecuteField
                draft={draft}
                edit={edit}
                diag={diag}
                preamble={preamble}
            />
            <FinishTargetField
                draft={draft}
                edit={edit}
                diag={diag}
                finishOptions={finishOptions}
            />
        </>
    )
);
