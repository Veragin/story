import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material';
import { GlobalThemeWrapper } from '@story/ui';
import { darkTheme } from './theme';
import '@story/ui/index.css';
import { goToLanding, STORY_ID } from '../core/story';
import { createModules } from './modules';

const start = async (rootElement: HTMLElement) => {
    const modules = await createModules();
    // loaded after createModules: the remaining singletons read the chosen backend when they are evaluated
    const [{ AppProviders }, { Shell }] = await Promise.all([
        import('./AppProviders'),
        import('../shell/Shell'),
    ]);
    createRoot(rootElement).render(
        <GlobalThemeWrapper>
            <ThemeProvider theme={darkTheme}>
                <AppProviders modules={modules}>
                    <Shell />
                </AppProviders>
            </ThemeProvider>
        </GlobalThemeWrapper>
    );
};

const rootElement = document.getElementById('root');

if (!STORY_ID) {
    goToLanding();
} else if (rootElement) {
    void start(rootElement);
}
