import { makeAutoObservable } from 'mobx';

export class ShellStore {
    controlBarEl: HTMLElement | null = null;

    constructor() {
        makeAutoObservable(this, {}, { autoBind: true });
    }

    setControlBarEl = (el: HTMLElement | null) => {
        this.controlBarEl = el;
    };
}

export const shell = new ShellStore();
