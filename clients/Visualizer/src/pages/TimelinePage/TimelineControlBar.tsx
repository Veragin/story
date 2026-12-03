import { observer } from 'mobx-react-lite';
import { styled } from '@mui/material';
import AlarmIcon from '@mui/icons-material/Alarm';
import { spacingCss } from '@story/ui';
import { AddButton } from '../../components/buttons/AddButton';
import { HelpButton } from '../../components/buttons/HelpButton';
import { TooltipIconButton } from '../../components/buttons/TooltipIconButton';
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
                <AddButton
                    label={_('Add new')}
                    disabled={store.status !== 'ready'}
                    onClick={onAdd}
                />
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
                <TooltipIconButton
                    title={
                        uiState.showTriggers
                            ? _('Hide time triggers')
                            : _('Show time triggers')
                    }
                    icon={AlarmIcon}
                    tone="inherit"
                    pressed={uiState.showTriggers}
                    onClick={uiState.toggleTriggers}
                />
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
