import { modals } from '../../shell';
import type { ChapterGraphStore } from './ChapterGraphStore';
import { AddCharacterDialog } from './AddCharacterDialog';
import { AddPassageDialog } from './AddPassageDialog';
import { ChapterInfoDialog } from '../../features/ChapterInfoForm/ChapterInfoDialog';

export const askAddCharacter = (
    store: ChapterGraphStore
): Promise<string | null> => {
    void store.refetchProject();
    return modals.ask<string | null>(
        (answer) => (
            <AddCharacterDialog
                store={store}
                onClose={() => answer(null)}
                onAdded={answer}
            />
        ),
        null
    );
};

export const openAddPassage = async (store: ChapterGraphStore) => {
    const passageId = await modals.ask<string | null>(
        (answer) => (
            <AddPassageDialog
                store={store}
                onClose={() => answer(null)}
                onCreated={answer}
                onAddCharacter={() => askAddCharacter(store)}
            />
        ),
        null
    );
    if (passageId) store.openEditor(passageId);
};

export const openChapterInfoDialog = (chapterId: string) =>
    modals.open((close) => (
        <ChapterInfoDialog chapterId={chapterId} onClose={close} />
    ));
