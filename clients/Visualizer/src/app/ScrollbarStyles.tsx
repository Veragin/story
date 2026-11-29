import { GlobalStyles, type Theme } from '@mui/material';

const SCROLLBAR_SIZE = 10;
const THUMB_INSET = 2;

const THUMB = 'rgba(255, 255, 255, 0.18)';
const THUMB_HOVER = 'rgba(255, 255, 255, 0.32)';
const THUMB_ACTIVE = 'rgba(255, 255, 255, 0.45)';

const scrollbarStyles = (theme: Theme) => ({
    // Chromium ignores ::-webkit-scrollbar once scrollbar-width/color is set, so those are Firefox-only
    '@supports not selector(::-webkit-scrollbar)': {
        '*': {
            scrollbarWidth: 'thin',
            scrollbarColor: `${THUMB} transparent`,
        },
    },
    '*::-webkit-scrollbar': {
        width: SCROLLBAR_SIZE,
        height: SCROLLBAR_SIZE,
        backgroundColor: 'transparent',
    },
    '*::-webkit-scrollbar-track, *::-webkit-scrollbar-corner': {
        backgroundColor: 'transparent',
    },
    '*::-webkit-scrollbar-thumb': {
        backgroundColor: THUMB,
        backgroundClip: 'padding-box',
        border: `${THUMB_INSET}px solid transparent`,
        borderRadius: SCROLLBAR_SIZE,
        minHeight: 32,
        transition: theme.transitions.create('background-color', { duration: theme.transitions.duration.shortest }),
    },
    '*::-webkit-scrollbar-thumb:hover': {
        backgroundColor: THUMB_HOVER,
    },
    '*::-webkit-scrollbar-thumb:active': {
        backgroundColor: THUMB_ACTIVE,
    },
    '*::-webkit-scrollbar-button': {
        display: 'none',
    },
});

export const ScrollbarStyles = () => <GlobalStyles styles={scrollbarStyles} />;
