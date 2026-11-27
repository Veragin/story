import { observer } from 'mobx-react-lite';
import { PasswordDialog } from '@story/ui';
import { useModules } from '../app/useModules';

export const LoginPrompt = observer(() => {
    const { auth } = useModules();
    return (
        <PasswordDialog
            open={auth.prompt !== null}
            storyName={auth.prompt?.storyName ?? ''}
            message={_('This story is locked. Enter its password to edit it.')}
            onSubmit={auth.submit}
            onCancel={auth.cancel}
            onRequestReset={auth.requestReset}
        />
    );
});
