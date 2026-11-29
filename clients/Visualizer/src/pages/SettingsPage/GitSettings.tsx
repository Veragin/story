import { observer } from 'mobx-react-lite';
import { HintText } from '../../components/feedback/HintText';
import { GitSettingsForm } from '../../features/git/GitSettingsForm';
import type { GitModule } from '../../modules/GitModule/GitModule';

type TProps = {
    git: GitModule;
};

export const GitSettings = observer(({ git }: TProps) =>
    git.available ? (
        <GitSettingsForm key={git.config?.version ?? 'none'} store={git} />
    ) : (
        <HintText>{_('Git is not available for this story.')}</HintText>
    )
);
