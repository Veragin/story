import { makeAutoObservable, runInAction } from 'mobx';
import {
    ENGINE_SECTIONS,
    isEngineSection,
    type TChangeEvent,
    type TDiagnosticDto,
    type TEngineSection,
    type TEngineSectionDto,
} from '@story/protocol';
import { deepEqual } from '@story/shared';
import type { TModules } from '../../app/useModules';
import type { EngineModule } from '../../modules/EngineModule/EngineModule';
import { errorMessage } from '../../core/http/errorMessage';
import { DraftResource } from '../../core/DraftResource/DraftResource';
import { writeResult } from '../../core/http/writeResult';
import { ENGINE_SECTION_INFO } from './engineSections';
import type { TRoute } from '../../shell';
import { getUiState, setUiState } from '../../core/uiState';
import type { StoryEvents } from '../../core/events/StoryEvents';
import { Subscriptions } from '../../core/events/Subscriptions';

export type TEngineDraft = { description: string; code: string };

type TEngineEditorOptions = {
    modules: Pick<TModules, 'engine'>;
    events?: StoryEvents;
};

// TypeScript's parser errors; their positions are relative to the code we sent
const isSyntaxError = (d: TDiagnosticDto) => d.code !== undefined && d.code < 2000;

const isEngineSectionDto = (value: unknown): value is TEngineSectionDto =>
    typeof value === 'object' &&
    value !== null &&
    'section' in value &&
    typeof value.section === 'string' &&
    isEngineSection(value.section) &&
    'implemented' in value;

const SECTION_KEY = 'engine.section';

const rememberedSection = (): TEngineSection => {
    const section = getUiState<unknown>(SECTION_KEY, null);
    return typeof section === 'string' && isEngineSection(section) ? section : ENGINE_SECTIONS[0];
};

const toDraft = (base: TEngineSectionDto): TEngineDraft => ({ description: base.description, code: base.code });

export class EngineEditorStore {
    section: TEngineSection = rememberedSection();
    sections: Partial<Record<TEngineSection, TEngineSectionDto>> = {};
    loaded = false;
    implementing = false;

    readonly resource: DraftResource<TEngineSectionDto, TEngineDraft>;
    private readonly engine: EngineModule;
    private readonly subscriptions: Subscriptions;

    constructor({ modules, events }: TEngineEditorOptions) {
        this.engine = modules.engine;
        this.subscriptions = new Subscriptions({
            events,
            subscribe: (events) => [events.subscribe('engine', this.onEngineEvent)],
            resync: () => void this.loadAll(),
            onStart: () => void this.loadAll(),
        });
        this.resource = new DraftResource<TEngineSectionDto, TEngineDraft>({
            toDraft,
            sameDraft: deepEqual,
            parseCurrent: (current) => (isEngineSectionDto(current) ? current : null),
            persistKey: (base) => `engine:${base.section}`,
            write: (base, draft, version) => writeResult(() => this.engine.save(base.section, version, draft)),
            onChange: () => this.remember(),
        });
        makeAutoObservable<EngineEditorStore, 'engine'>(this, { engine: false }, { autoBind: true });
    }

    get selected(): TEngineSectionDto | undefined {
        return this.sections[this.section];
    }

    get codeOpen(): boolean {
        const { base, draft } = this.resource;
        if (!base || !draft) return false;
        return this.implementing || base.implemented || draft.code !== base.code;
    }

    get codeDiagnostics(): TDiagnosticDto[] {
        const file = this.resource.base?.file;
        return this.resource.diagnostics.filter((d) => d.file === file && isSyntaxError(d));
    }

    get hasTypeErrors(): boolean {
        return this.resource.diagnostics.some((d) => !isSyntaxError(d));
    }

    // a bare `engine` route comes back to the selected section
    keeps(route: TRoute): boolean {
        return route.page === 'engine' && (route.section === undefined || route.section === this.section);
    }

    start(): () => void {
        return this.subscriptions.start();
    }

    show(section: TEngineSection) {
        if (section === this.section) return;
        this.section = section;
        setUiState(SECTION_KEY, section);
        this.implementing = false;
        this.resource.reset();
        const current = this.selected;
        if (current) this.resource.load(current);
    }

    setDescription(description: string) {
        const draft = this.resource.draft;
        if (draft) this.resource.edit({ ...draft, description });
    }

    setCode(code: string) {
        const draft = this.resource.draft;
        if (draft) this.resource.edit({ ...draft, code });
    }

    implementManually() {
        const { base, draft } = this.resource;
        if (!base || !draft) return;
        this.implementing = true;
        if (!base.implemented && draft.code === base.code) {
            this.resource.edit({ ...draft, code: ENGINE_SECTION_INFO[base.section].starter });
        }
    }

    async remove(): Promise<boolean> {
        const removed: { dto?: TEngineSectionDto } = {};
        const ok = await this.resource.remove(async (base) => {
            const result = await writeResult(() => this.engine.remove(base.section, base.version));
            if (result.status !== 'ok') return result;
            removed.dto = result.value;
            return { status: 'ok', value: { ok: true } };
        });
        const missing = removed.dto;
        if (ok && missing) {
            runInAction(() => {
                this.sections[missing.section] = missing;
                if (missing.section === this.section) {
                    this.implementing = false;
                    this.resource.load(missing);
                }
            });
        }
        return ok;
    }

    async loadAll() {
        await Promise.all(ENGINE_SECTIONS.map((section) => this.refresh(section)));
        runInAction(() => {
            this.loaded = true;
        });
    }

    async refresh(section: TEngineSection) {
        let current: TEngineSectionDto;
        try {
            current = await this.engine.get(section);
        } catch (e) {
            if (section === this.section) runInAction(() => this.resource.showLoadError(errorMessage(e)));
            return;
        }
        runInAction(() => {
            this.sections[section] = current;
            if (section === this.section) this.sync(current);
        });
    }

    private sync(current: TEngineSectionDto) {
        const resource = this.resource;
        if (!resource.base && !resource.stale) resource.load(current);
        else resource.external(current);
    }

    private remember() {
        const base = this.resource.base;
        if (base) this.sections[base.section] = base;
    }

    private onEngineEvent(event: TChangeEvent) {
        if (isEngineSection(event.id)) void this.refresh(event.id);
        else void this.loadAll();
    }
}
