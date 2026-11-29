import { observer } from 'mobx-react-lite';
import { styled, ToggleButton, Tooltip } from '@mui/material';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AlarmIcon from '@mui/icons-material/Alarm';
import { spacingCss } from '@story/ui';
import { AddButton } from '../../components/buttons/AddButton';
import { HelpButton } from '../../components/buttons/HelpButton';
import { SelectInput } from '../../components/inputs/SelectInput';
import { ControlBar } from '../../shell';
import type { TimelineStore } from './TimelineStore';
import { openTimelineHelp } from './timelineDialogs';

const ALL = '__all__';

type TProps = {
    store: TimelineStore;
    onAdd: () => void;
};

export const TimelineControlBar = observer(({ store, onAdd }: TProps) => {
    const { uiState } = store;
    return (
        <ControlBar>
            <SControls>
                <SCharacter>
                    <SelectInput
                        ariaLabel={_('Character')}
                        value={uiState.characterId ?? ALL}
                        onChange={(id) =>
                            uiState.setCharacter(id === ALL ? null : id)
                        }
                        options={[
                            { id: ALL, label: _('All characters') },
                            ...store.characters.map((c) => ({
                                id: c.id,
                                label: c.name,
                            })),
                        ]}
                    />
                </SCharacter>
                <AddButton
                    variant="outlined"
                    tone="inherit"
                    disabled={store.status !== 'ready'}
                    onClick={onAdd}
                />
                <Tooltip
                    title={
                        uiState.showConnections
                            ? _('Hide connections')
                            : _('Show connections')
                    }
                >
                    <ToggleButton
                        value="showConnections"
                        size="small"
                        selected={uiState.showConnections}
                        onChange={uiState.toggleConnections}
                    >
                        <AccountTreeIcon fontSize="small" />
                    </ToggleButton>
                </Tooltip>
                <Tooltip
                    title={
                        uiState.showTriggers
                            ? _('Hide time triggers')
                            : _('Show time triggers')
                    }
                >
                    <ToggleButton
                        value="showTriggers"
                        size="small"
                        selected={uiState.showTriggers}
                        onChange={uiState.toggleTriggers}
                    >
                        <AlarmIcon fontSize="small" />
                    </ToggleButton>
                </Tooltip>
                <HelpButton onClick={() => openTimelineHelp()} />
            </SControls>
        </ControlBar>
    );
});

const SControls = styled('div')`
    display: flex;
    align-items: center;
    gap: ${spacingCss(1)};
`;

const SCharacter = styled('div')`
    min-width: 170px;
`;
