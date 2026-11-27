import { observer } from 'mobx-react-lite';
import type { TIllustratedPassageDto } from '@story/protocol';
import { FormImageEditor } from '../../../features/ImageEditor/FormImageEditor';
import { isIllustrated } from './isIllustrated';
import type { TFieldsProps } from './types';

export const IllustrationFields = observer(
    ({
        draft,
        edit,
        diag,
    }: Pick<
        TFieldsProps<TIllustratedPassageDto>,
        'draft' | 'edit' | 'diag'
    >) => (
        <FormImageEditor
            label={_('Image')}
            owner="passages"
            id={draft.passageId}
            linkFrom={draft.file}
            value={draft.image}
            onChange={(v) =>
                edit((d) => isIllustrated(d) && (d.image = v ?? ''))
            }
            diagnostics={diag('image')}
        />
    )
);
