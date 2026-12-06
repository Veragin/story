import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { isCode, type TPassageType } from '@story/protocol';
import { SidebarHeading } from '../../../components/layout/SidebarHeading';
import { isIllustrated } from './isIllustrated';
import { PassageTypeMenu } from './PassageTypeMenu';
import type { TFieldsProps } from './types';

type TProps = Pick<TFieldsProps, 'draft' | 'edit'> & {
    onChangeType: (type: TPassageType) => void;
};

export const PassageHeading = observer(
    ({ draft, edit, onChangeType }: TProps) => {
        const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
        const chip = {
            badge: draft.type,
            chipTitle: _('Change the passage type'),
            onChipClick: setMenuAnchor,
        };
        return (
            <>
                {isIllustrated(draft) && !isCode(draft.title) ? (
                    <SidebarHeading
                        title={draft.title}
                        placeholder={draft.localId}
                        dataField="title"
                        onTitleChange={(title) =>
                            edit((d) => isIllustrated(d) && (d.title = title))
                        }
                        {...chip}
                    />
                ) : (
                    <SidebarHeading title={draft.localId} {...chip} />
                )}
                {menuAnchor && (
                    <PassageTypeMenu
                        anchorEl={menuAnchor}
                        value={draft.type}
                        onChange={onChangeType}
                        onClose={() => setMenuAnchor(null)}
                    />
                )}
            </>
        );
    }
);
