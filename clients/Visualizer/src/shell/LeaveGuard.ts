import { createElement } from 'react';
import type { TRoute } from './router';
import { modals } from './modals';
import { LeaveDialog, type TLeaveChoice } from './LeaveDialog';

type TLeaveSourceBase = {
    label: string;
    isDirty: () => boolean;
    save: () => Promise<boolean>;
};

export type TLeaveSource = TLeaveSourceBase &
    (
        | {
              discard: () => void;
              // the target route still shows this draft
              keeps?: (route: TRoute) => boolean;
          }
        | {
              // saves by itself and flushes when its page goes, so only a reload or closing the tab asks
              autosaves: true;
          }
    );

export type TAskLeave = (label: string) => Promise<TLeaveChoice>;

type TLeaveGuardOptions = {
    ask: TAskLeave;
    target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
};

const askLeave: TAskLeave = (label) =>
    modals.ask<TLeaveChoice>((answer) => createElement(LeaveDialog, { label, onAnswer: answer }), 'stay');

const defaultTarget = () => (typeof window === 'undefined' ? null : window);

export class LeaveGuard {
    private readonly sources = new Set<TLeaveSource>();
    private readonly ask: TAskLeave;
    private readonly target: TLeaveGuardOptions['target'];

    constructor({ ask, target = defaultTarget() }: TLeaveGuardOptions) {
        this.ask = ask;
        this.target = target;
    }

    register = (source: TLeaveSource): (() => void) => {
        if (this.sources.size === 0) this.target?.addEventListener('beforeunload', this.onBeforeUnload);
        this.sources.add(source);
        let registered = true;
        return () => {
            if (!registered) return;
            registered = false;
            this.sources.delete(source);
            if (this.sources.size === 0) this.target?.removeEventListener('beforeunload', this.onBeforeUnload);
        };
    };

    blocks = (route: TRoute): boolean => this.blocking(route).length > 0;

    // asks for each dirty draft in turn; false keeps the user where they are
    confirm = async (route: TRoute): Promise<boolean> => {
        for (const source of this.blocking(route)) {
            if (!source.isDirty()) continue;
            const choice = await this.ask(source.label);
            if (choice === 'stay') return false;
            if (choice === 'discard') source.discard();
            else if (!(await source.save())) return false;
        }
        return true;
    };

    private blocking(route: TRoute) {
        return [...this.sources].flatMap((source) =>
            'discard' in source && source.isDirty() && !source.keeps?.(route) ? [source] : []
        );
    }

    // browsers show only their own prompt here, so there is no Save
    private onBeforeUnload = (event: Event) => {
        const dirty = [...this.sources].filter((source) => source.isDirty());
        if (dirty.length === 0) return;
        dirty.forEach((source) => {
            if ('autosaves' in source) void source.save();
        });
        event.preventDefault();
    };
}

export const leaveGuard = new LeaveGuard({ ask: askLeave });
