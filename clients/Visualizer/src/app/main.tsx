import { createRoot } from 'react-dom/client';
import { AppProviders } from './AppProviders';
import { Shell } from '../shell/Shell';
import { ThemeProvider } from '@mui/material';
import { GlobalThemeWrapper } from '@story/ui';
import { darkTheme } from './theme';
import { ScrollbarStyles } from './ScrollbarStyles';
import '@story/ui/index.css';
import { goToLanding, STORY_ID } from '../core/story';
import { createModules } from './modules';

const start = async (rootElement: HTMLElement) => {
    const modules = await createModules();
    createRoot(rootElement).render(
        <GlobalThemeWrapper>
            <ThemeProvider theme={darkTheme}>
                <ScrollbarStyles />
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
