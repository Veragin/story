import { useEffect } from 'react';
import { IconButton, styled, Tooltip } from '@mui/material';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import { observer } from 'mobx-react-lite';
import { useModules } from '../app/useModules';

export const AiButton = observer(() => {
    const { ai: store, story } = useModules();
    const info = story.info;
    const aiFeature = info?.access === 'edit' && info.aiFeature;

    useEffect(
        () => (aiFeature ? store.start() : undefined),
        [aiFeature, store]
    );

    if (!aiFeature || !store.available) return null;

    return (
        <Tooltip
            title={
                store.open ? _('Close the AI agent') : _('Open the AI agent')
            }
        >
            <SButton
                color="inherit"
                size="small"
                aria-label={_('AI agent')}
                aria-pressed={store.open}
                onClick={store.toggle}
                $active={store.open}
            >
                <SmartToyIcon />
            </SButton>
        </Tooltip>
    );
});

const SButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== '$active',
})<{ $active: boolean }>`
    flex-shrink: 0;
    background-color: ${({ $active }) =>
        $active ? 'rgba(255, 255, 255, 0.2)' : 'transparent'};
`;
