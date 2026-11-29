import { useEffect, useState } from 'react';
import { Alert, Typography } from '@mui/material';
import { observer } from 'mobx-react-lite';
import { FormPage } from '../../components/layout/FormPage';
import { MasterDetailPage } from '../../components/layout/MasterDetailPage';
import {
    SideMenu,
    type TSideMenuEntry,
} from '../../components/layout/SideMenu';
import { useModules } from '../../app/useModules';
import {
    PageContainer,
    router,
    SETTINGS_SECTIONS,
    type TRoute,
    type TSettingsSection,
} from '../../shell';
import { AiSettings } from './AiSettings';
import { GeneralSettings } from './GeneralSettings';
import { GitSettings } from './GitSettings';
import { SettingsStore } from './SettingsStore';
import { useLeaveGuard } from '../../features/resourceEditor/useLeaveGuard';

const DEFAULT_SECTION: TSettingsSection = 'general';

const SECTION_TITLES: Record<TSettingsSection, () => string> = {
    general: () => _('General'),
    ai: () => _('AI'),
    git: () => _('Git'),
};

type TProps = {
    section?: TSettingsSection;
};

const keepsSettings = (route: TRoute) => route.page === 'settings';

export const SettingsPage = observer(
    ({ section = DEFAULT_SECTION }: TProps) => {
        const { git, ai, story } = useModules();
        const [store] = useState(() => new SettingsStore({ story, git }));
        useLeaveGuard(store.resource, {
            label: _('Story settings'),
            keeps: keepsSettings,
        });

        useEffect(() => void store.load(), [store]);
        useEffect(() => git.start(), [git]);
        useEffect(() => ai.start(), [ai]);

        const entries = SETTINGS_SECTIONS.map(
            (name): TSideMenuEntry => ({
                name,
                label: SECTION_TITLES[name](),
                href: router.href({ page: 'settings', section: name }),
                selected: section === name,
                unsaved:
                    name === 'general' && section !== 'general' && store.dirty,
            })
        );

        const renderSection = () => {
            switch (section) {
                case 'general':
                    return <GeneralSettings store={store} story={story} />;
                case 'ai':
                    return (
                        <AiSettings aiFeature={store.info?.aiFeature} ai={ai} />
                    );
                case 'git':
                    return <GitSettings git={git} />;
            }
        };

        return (
            <PageContainer>
                <MasterDetailPage
                    list={
                        <SideMenu
                            groups={[{ title: _('Story settings'), entries }]}
                        />
                    }
                >
                    <FormPage>
                        <Typography variant="h6" component="h1">
                            {SECTION_TITLES[section]()}
                        </Typography>
                        {(store.resource.loadError ??
                            store.resource.saveError) && (
                            <Alert severity="error">
                                {store.resource.loadError ??
                                    store.resource.saveError}
                            </Alert>
                        )}
                        {renderSection()}
                    </FormPage>
                </MasterDetailPage>
            </PageContainer>
        );
    }
);
