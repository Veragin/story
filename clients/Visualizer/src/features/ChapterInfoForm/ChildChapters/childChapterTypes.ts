export type TNewChapter = { chapterId: string; title: string };

export type TChildChapterActions = {
    open: (chapterId: string) => void;
    create?: (chapter: TNewChapter) => Promise<string>;
};
