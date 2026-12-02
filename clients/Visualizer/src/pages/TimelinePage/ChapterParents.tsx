import { observer } from 'mobx-react-lite';
import { Link, styled } from '@mui/material';
import { spacingCss } from '@story/ui';
import { FormSection } from '../../components/form/FormSection';
import type { TimelineStore } from './TimelineStore';

type TProps = {
    store: TimelineStore;
    chapterId: string;
};

export const ChapterParents = observer(({ store, chapterId }: TProps) => {
    const parentIds = store.parentChapterIds(chapterId);
    if (parentIds.length === 0) return null;
    return (
        <FormSection title={_('Parent chapters')}>
            <SList data-field="parents">
                {parentIds.map((id) => (
                    <Link
                        key={id}
                        component="button"
                        type="button"
                        underline="hover"
                        data-parent={id}
                        onClick={() =>
                            store.uiState.select({ kind: 'chapter', id })
                        }
                    >
                        {store.chapterTitle(id)}
                    </Link>
                ))}
            </SList>
        </FormSection>
    );
});

const SList = styled('div')`
    display: flex;
    flex-wrap: wrap;
    gap: ${spacingCss(0.5)} ${spacingCss(1.5)};
`;
