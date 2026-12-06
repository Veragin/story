import { HintText } from '../../../components/feedback/HintText';

type TProps = {
    docComment: string;
};

export const PassageNotesHint = ({ docComment }: TProps) =>
    docComment.trim() === '' ? null : (
        <HintText data-notes-hint>
            {_('Has notes: switch to Draft to see them')}
        </HintText>
    );
