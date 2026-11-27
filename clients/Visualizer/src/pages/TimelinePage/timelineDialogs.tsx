import { modals } from '../../shell';
import { AddTimelineItemDialog } from './AddTimelineItemDialog';
import type { TimelineStore } from './TimelineStore';
import { TimelineHelpDialog } from './TimelineHelpDialog';
import { TriggerDialog } from './TriggerDialog';

export const openTrigger = (store: TimelineStore, triggerId: string) =>
    modals.open((close) => (
        <TriggerDialog store={store} triggerId={triggerId} onClose={close} />
    ));

export const askAddTimelineItem = (store: TimelineStore, time: number) =>
    modals.ask<string | null>(
        (answer) => (
            <AddTimelineItemDialog
                store={store}
                time={time}
                onCreated={answer}
                onClose={() => answer(null)}
            />
        ),
        null
    );

export const openTimelineHelp = () =>
    modals.open((close) => <TimelineHelpDialog onClose={close} />);
