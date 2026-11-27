# Visualizer refactoring plan

Scope: `clients/Visualizer/src`, which has 495 files and about 47k lines including tests. Research date: 2026-11-27, on branch `visualiser-improvments`.

Goals:

1. **Remove duplication.** Unify code that does the same job in different ways.
2. **Keep `components/` for basic, reusable UI only.**
3. **Split the source tree by kind of code:**
   - _modules_: typed agents that talk to the server and own server state;
   - _features_ and _pages_: UI, where each folder implements one part;
   - _components_: basic UI building blocks;
   - _core_ and _utils_: infrastructure and helpers.
4. **Split the large files.**
5. **Fix naming** so files follow the `CLAUDE.md` rules:
   - `lowercase.ts` means several related exports.
   - `Uppercase.ts(x)` means one primary export with the file's name.
   - One component per file.
   - No `as` casts and no `!` assertions.

Every phase below can be merged on its own. After each one, `yarn typecheck`, `yarn vitest run --project visualizer-client` and `yarn lint` must pass. Phases 1–3 are mostly file moves. Do them first, in short-lived PRs, so other branches don't drift too far.

---

## 1. Current state: main findings

### 1.1 Architecture

- **One flat API.** The single `TVisualizerApi` type (`api/types.ts:86-175`) has about 72 methods (the protocol has 95 routes).
  - It has one HTTP implementation (`api/httpApi.ts`), where every method is a one-line passthrough to `request(route, params, body)`.
  - It also has one mock (`api/mockApi.ts`, 873 lines). The mock is only partly split: git, ai, structure and engine are `Pick<>` sub-factories, each with a different context and return shape.
  - Writes that must not notify the story are hard-coded as a list of route names (`httpApi.ts:39-58`, `NOT_STORY_WRITES`).
- **Only Entities, Structure, Git and AI have a domain store.** For every other domain, the page store calls `api.*` itself: ChapterGraphStore, TimelineStore, MapPageStore, EngineEditorStore, PassageEditorStore, ChapterInfoEditorStore, StorySettingsStore and SourceEditorStore.
  - `MapPageStore` calls `api.*Entity` directly instead of going through `EntityStore` (`MapPageStore.ts:251,334,543,659,706`).
  - `getStoryInfo` is fetched in three separate places: `shell/storyInfoStore.ts:25`, `StorySettingsStore.ts:88`, `MapPageStore.ts:244`.
  - The images domain has no store. `ImageEditor.tsx:123,185,205,232` and `useImageFiles.ts:17` call the API from inside components.
- **Stores are wired up in four different ways:**
  - module-level singletons (`context.ts`, `Entities/index.tsx:30-44`, `EnginePage.tsx:24-28`);
  - `useState(() => new …)` (Timeline, Chapter, Settings);
  - `useEffect` + `setStore` (`Map/index.tsx:9-31`);
  - `api` passed down as a prop (`ChapterPage → PassageEditor`, `ChapterInfoDialog`, `SourceEditorDialog`, `GeneralSettings`, …).

  Constructor arguments are also inconsistent: some stores take an options object, others take positional arguments (`TimelineStore(api, events, …)`, `SourceEditorStore(owner, id, api, events)`).
- **Production code imports from the mock.** `displayText` and `extractEdges` live in `api/mockApi.ts:85,91`. Production code (graph, timeline, map, entities, AI) imports them through the `api/index.ts` barrel, which re-exports them from `mockApi`.
- **The mock is built in production.** `api/index.ts` imports `createMockApi` statically and calls it even in HTTP mode, so the mock and its seed data are bundled and built on every start.

### 1.2 Same thing, implemented differently

| #   | Concern | Variants found |
| --- | ------- | -------------- |
| D1  | **Editor draft/save/conflict** | 4 stores use `stores/DraftResource.ts`: EntityForm, CatalogForm, StructureEditor, EngineEditor. 4 stores have their own copy: `ChapterInfoEditorStore`, `PassageEditorStore`, `LocationEditorStore`, `StorySettingsStore`. They differ in the conflict field name (`stale` vs `conflict`), its shape (`{current}` vs a bare DTO), how dirty state is compared (`same` vs `stableJson`), and what `discard` and `keepMine` do. |
| D2  | **"Keep my edits, take the server's value for untouched fields" merge** | 3 copies: `ChapterInfoEditorStore.ts:145-160`, `PassageEditorStore.ts:163-177`, `LocationEditor/draft.ts:31-34` |
| D3  | **Drafts saved to session storage** | 3 copies, each with its own key and shape: `EntityFormStore.ts:293-347`, `ChapterInfoEditorStore.ts:146,218-234`, `PassageEditorStore.ts:20,75-82` |
| D4  | **Loading the selected entity or catalog entry** | `EntityFormStore` ≈ `CatalogFormStore` almost line for line: `start` `:157-168`/`:59-70`, `refreshSelected` `:248-270`/`:108-128`, `load` `:272-291`/`:130-149`, event filter `:311-316`/`:157-162` |
| D5  | **Store lifecycle and event subscription** | `RefCountedSubscription` + `start(): release` (Entity, Structure, Git, Ai); `offs[]` + `start/dispose` (Engine, Catalog, EntityForm); `disposers[]` + `destroy` (Source, ChapterGraph); `init/destroy` (Map); `load/start/dispose` (Timeline). `ai/PassageIndex.ts:107-114` **never unsubscribes**. That is harmless today, because the subscribing instance is an app-lifetime singleton (`context.ts:28`) and the fallback in `AiStore.ts:68` gets no `events`, but it would leak as soon as the index became per-mount. The "subscribe → resync → reload" code is copy-pasted (`EntityStore.ts:90-95` ≈ `StructureStore.ts:185-190`). |
| D6  | **Stale (version conflict) payload** | `isStaleError(e, guard)` is used in Source and Location. Elsewhere the payload is read through an unchecked `e.current as TXDto` cast, 9 times: `ChapterGraphStore.ts:415`, `ChapterInfoEditorStore.ts:122`, `PassageEditorStore.ts:145`, `MapPageStore.ts:459`, `TimelineStore.ts:415,477,545,550,551`. There are also about 30 inline checks of `e instanceof ApiError && e.isStale`. |
| D7  | **Load and save errors** | `resource.error` / `error` / `loadError + saveError` / git's own `{code,message,files}` / AI `status: 'no_credits'`. Requests that may arrive out of order are guarded four ways: `loadToken`, `listTokens`, `epoch`, `generation`. |
| D8  | **Debounced autosave with retry on stale** | `MapPageStore.ts:391-480` (`MAX_STALE_RETRIES = 3`), `ChapterGraphStore.ts:353-426` (1 retry), `TimelineStore.ts:372,402-458` (one queue per key, 1 retry) |
| D9  | **Saving the camera position** | `MapPageStore.ts:186-196` (250 ms), `TimelineStore.ts:212-218` (200 ms), `ChapterGraphCanvas.tsx:322-334` (250 ms) |
| D10 | **Showing errors to the user** | Map uses a notice banner, Timeline a toast through `deps.notify`, Chapter throws `ReferencedError` and then calls `modals.alert`, and the editors use DraftResource fields |
| D11 | **Create dialogs** | 9 dialogs repeat `AppDialog + useDialogSubmit + DialogButtons("Create") + showIdError`. They differ in how "already exists" is mapped (3 ways), in the disabled rule (`touched && !canSubmit` vs `!canSubmit`), and in the ID regex (see D12). Some open with `modals.ask` (Structure) and some with `modals.open` + `onCreated` (Entities). |
| D12 | **ID validation (contains bugs)** | 4 client regexes for one concept. `Chapter/dialogUtils.ts:1` `/^[A-Za-z_][A-Za-z0-9_]*$/`. `Timeline/AddTimelineItemDialog.tsx:14` `/^[a-zA-Z][a-zA-Z0-9]*$/`. `Entities/entityFields.ts:16` = `Map/MapPageStore.ts:56` `/^[a-z][A-Za-z0-9_]*$/` (exact duplicate). `Structure/CreateClassDialog.tsx:24` `/^[a-z][A-Za-z0-9]*$/`. The server checks every entity, catalog entry, chapter, trigger, character and passage ID with **one** rule, `/^[a-z][A-Za-z0-9_]*$/` (`server/src/project/story.ts:30`, `assertId`, used in `writers/{chapters,passages,triggers,entities,catalogs}.ts`). Catalog names use `/^[a-z][A-Za-z0-9]*$/` (`server/src/project/writers/structure.ts:62`). So the Chapter and Timeline dialogs are wrong; see §9 Q1. |
| D13 | **"Still referenced" dialog** | Wrapped twice: `Chapter/dialogs.tsx:9-25` and `Timeline/timelineDialogs.tsx:9-20` |
| D14 | **How stores get UI callbacks (confirm, alert, notify)** | Timeline gets a `deps` object, Map gets `confirm`/`askDelete` options, and Chapter's dialogs import singletons directly |
| D15 | **Colour from a string hash** | `MapPageStore.ts:63` (fixed palette), `TimelineView.ts:44` (hsl 40%/34%), `Chapter/graph/colors.ts:1` (hsl 65%/62%) |
| D16 | **Form wrappers** | `createFormInput()` is used by 12 inputs. 6 editors write their own `splitFormProps + FormField` (`FormArrayEditor`, `FormFunctionEditor`, `FormObjectEditor`, `FormValueEditor`, `FormImageEditor`, `FormStructureEditor`). `FormDescriptionInput` uses neither. |
| D17 | **View-mode toggle** | `buttons/ViewToggle` is only a styled group. `ObjectViewToggle.tsx:62-95` and `FunctionEditor.tsx:71-117` each build their own buttons. `useViewToggle.tsx` is not a hook: it returns JSX and calls no hooks. |
| D18 | **Error alerts** | `ErrorAlert` and `LoadErrorState` each define an identical `SAlert`. `LoadErrorState` is just `ErrorAlert` plus a retry button. |
| D19 | **Section and heading components** | `SectionTitle`, `PanelSection` and `FormSection` all draw "label + actions" in different typography. `SidebarHeading` and `EditorHeader` both draw a title with a chip. |
| D20 | **Canvas input and render loop** | `MapEditor/MapEngine/Draw.ts:39-55` repeats Scene's device-pixel-ratio (DPR) handling, resize observer and requestAnimationFrame (rAF) loop. `MouseListener.ts` repeats Scene's pointer and wheel zoom. `TimelineView.ts:98-146` turns off Scene's wheel zoom and copies the formula. `MapCanvas.tsx` stacks two canvases with two resize observers. The tooltip `STooltip` is duplicated in `ChapterGraphCanvas` and `Timeline/index.tsx:221-232`. |
| D21 | **Opening the SSE stream** | "Probe with a plain request on give-up to trigger the 401 prompt" exists twice (`api/index.ts:32-34`, `httpApi.ts:138-145`). Reconnect after re-login is wired twice (`api/index.ts:35`, `AiStore.ts:306-311`). The event guards `isStoryEvent` and `isAiEvent` are written in parallel. |
| D22 | **MobX setup** | `makeAutoObservable` + autoBind; `makeAutoObservable` with about 20 `false` overrides (`TimelineStore.ts:91-116`); `makeObservable` + arrow fields (Map, Settings) |
| D23 | **Small duplicates** | `idFromTitle.ts:6` redefines `capitalize` from `@story/shared`. The same "start and release the entity and structure stores" code appears three times (`useStructureStores.ts`, `Entities/index.tsx:52-63`, `StructurePage.tsx:31-38`). `SList` is styled identically in `ArrayEditor:126-132` and `StringListInput:103-109`. |

### 1.3 `components/` contains domain code

- **Story-value editors that depend on `structure/` and `values/`:**
  - `editors/ValueEditor`, `ArrayEditor`, `ObjectEditor/*`, `FunctionEditor`;
  - `editors/StructureEditor/*`, with `FieldTypePicker` at 329 lines. `ObjectEditor/AddFieldRow.tsx:7` imports `StructureEditor/FieldTypePicker`, so the two editors are coupled.
- **Images and AI:** `editors/ImageEditor.tsx` (456 lines) imports the `api`, `aiStore`, `modals` and `storyInfo` singletons. The same applies to `ImageDescriptionInput`, `GenerateImageButton`, `imageGeneration`, `imageUpload`, `imagePreview` and `useImageFiles`.
- **Source editor:** `code/SourceEditorDialog` and `SourceEditorStore` import `api`. `openSourceEditor.tsx` loads them lazily.
- **The `TMaybeCode` input family:** `code/CodeFallback`, `CodeValue`, 7 `MaybeCode*` files, 5 `FormMaybeCode*` files and `maybeCodeProps`. `MaybeCodeTimeInput`, `MaybeCodeTimeRangeInput`, `TimeRangeInput`, `TimeInput` and `timeRange` form one chain behind a single field in `ChapterInfoForm`.
- **Editor-resource UI** (the view side of DraftResource): `layout/editorSource.ts` (the `IEditorSource` contract), `layout/EditorHeader`, `layout/SaveControls`, `feedback/ConflictAlert`, `feedback/Notices`, `feedback/DiagnosticsList`, `form/FieldDiagnostics`, `feedback/ReferenceList`, `dialog/ReferencesDialog` and `components/clearedReferences.ts`.
- **Time-domain inputs:** `inputs/DeltaTimeInput` (`TDeltaTimeDto`) and `inputs/timeRange.ts`.
- **No dead files.** Every file in `components/` has a live consumer, although some only reach it through another `components/` file.

### 1.4 Code that is shared but lives in the wrong place

- **Owned by one page, used by others:**
  - `pages/Structure/DataTypeSection.tsx` is used by Chapter and Entities.
  - `pages/Chapter/ChapterInfoForm/*` is used by `Timeline/ChapterSidebar.tsx:17-20`.
  - `pages/Chapter/editor/diagnostics.ts` holds generic diagnostics mapping, while Entities filters diagnostics differently (`EntityFormStore.ts:141-151`).
  - The `coalesce` helper is defined inside `ChapterGraphStore.ts:52-72`.
- **`MapEditor/` is not a feature of its own.** It is the tile layer of the Map page, and `pages/Map` is its only importer.
- **Test helpers** live in `components/inputs/__tests__/dom.ts` and `harness.tsx`, but 48 test files across the app import them.
- **Root-level files:**
  - Used by one feature only: `color.ts` (Map), `typeRefs.ts` (Map, Entities), `download.ts` (ImageEditor).
  - Generic utilities: `deepEqual.ts` (8 consumers: 7 stores and store helpers plus `TriggerDialog.tsx`; `@story/shared` has no equivalent, and the other clients have no copy) and `idFromTitle.ts`.
  - Two editor stores compare drafts by serialising them instead of calling `deepEqual`: `PassageEditorStore.ts:24-30` (`stableJson`) and `ChapterInfoEditorStore.ts:182-194` (JSON `same`).
  - `hooks/` holds a single file, `useRowList`, which only `components/` uses.

### 1.5 Naming and style

- **Page entry points are named inconsistently.** `Map/index.tsx`, `Timeline/index.tsx` and `Entities/index.tsx` are pages, while other folders use `ChapterPage.tsx`, `StructurePage.tsx`, `StorySettingsPage.tsx` and `EnginePage.tsx`. The dialog wrapper file is `dialogs.tsx` in Chapter but `<page>Dialogs.tsx` elsewhere.
- **Subfolder layout differs between pages.** Timeline has `store/` and `canvas/`. Chapter has `graph/` but keeps its store at the page root. Map is flat.
- **Lowercase files with a single export:** `mapRoute.ts`, `entityFormProps.ts`, `graph/colors.ts`, `newPassageOption.ts`, `passageKinds.ts`.
- **Uppercase files with extra exports:**
  - `MapPageStore.ts`: 13 exports, including colour helpers and `LOCATION_ID_RE`;
  - `TimelineStore.ts`: `toastNotify`, `CHAPTER_HEIGHT`;
  - `TimelineView.ts`: `locationColor`;
  - `ChapterGraphStore.ts`: `ReferencedError`, `uiKeys`;
  - `Draw.ts`: `textColorFor`, `descriptionLines`;
  - `MapEngine/constants.ts`, which MapPageStore imports.
- **Other naming problems:**
  - 20 `.tsx` files contain no JSX, for example `form/Form*Input.tsx`, `FormFields.tsx` and `layout/InlineRow.tsx`.
  - `layout/formLayout.ts` exports 3 styled components.
  - `MapEditor/components/Palette/List.tsx` has a generic name.
  - `mockEngineApi.ts:38` contains a TSX `Topbar` component.
- **Style rules:**
  - Already clean: no `.then(`, no `export default`, no `React.FC`.
  - About 57 `as` casts outside tests: `mockApi` 18, `httpApi` 12, `PassageEditorStore` 8 (record casts), `TimelineStore` 5, `canvas/Emitter` 3, and one each in about a dozen other files, including the stale-payload casts (D6).
  - 13 calls of `.catch(() => null)`.
  - Many `as` and `!` in tests: Entities 31/6, Timeline 5/11.

---

## 2. Target structure

```
src/
  app/                         composition root and providers
    main.tsx
    AppProviders.tsx           was Wrapper.tsx: theme, modules context, TimeManager
    modules.ts                 builds TModules (http, or the mock through a dynamic import); replaces api/index.ts and context.ts
    useModules.ts              React access: const { git, chapters } = useModules()
    theme.ts
  core/                        infrastructure, no story domain
    http/                      createRequest, ApiError, errorMessage, writeResult/failureOf, staleConflict
    events/                    StoryEvents (was ApiEvents), ReconnectingEventSource, Subscriptions
    DraftResource/             DraftResource.ts, mergeDraft.ts, draftStorage.ts
    AutoSaver.ts               debounced save, stale retry, flush on dispose (D8)
    mock/                      mockContext.ts (versions, emit, delay, checkVersion), seed helpers
    uiState.ts                 was ui-state.ts
  domain/                      pure story-domain logic, no IO
    structure/                 was structure/ + typeRefs.ts
    values/                    was values/
    passageText.ts             displayText, extractEdges (moved out of mockApi)
    diagnostics.ts             was pages/Chapter/editor/diagnostics.ts + api/diagnostics.ts
  modules/                     typed agents: requests + responses + server state, no React
    AuthModule/  StoryModule/  ChapterModule/  EntitiesModule/  StructureModule/
    MapModule/   EngineModule/ SourceModule/   ImageModule/     GitModule/  AiModule/
  features/                    UI parts used by more than one page
    resourceEditor/            EditorHeader, SaveControls, ConflictAlert, Notices, DiagnosticsList, FieldDiagnostics,
                               ReferenceList, ReferencesDialog, clearedReferences, editorSource, useLeaveGuard
    valueEditors/              ValueEditor, ObjectEditor/, ArrayEditor, FunctionEditor, Form*Editor,
                               maybeCode/ (CodeFallback, CodeValue, MaybeCode*, FormMaybeCode*), time/ inputs
    StructureEditor/           was components/editors/StructureEditor + pages/Structure/DataTypeSection
    ImageEditor/               ImageEditor split (see §5), ImageDescriptionInput, GenerateImageButton, download.ts
    SourceEditorDialog/        SourceEditorDialog, SourceEditorStore, openSourceEditor
    ChapterInfoForm/           was pages/Chapter/ChapterInfoForm (also used by Timeline)
    git/                       was git/*.tsx (UI only: GitMenu, dialogs, settings form)
    AiSidebar/                 was ai/*.tsx (UI only)
  pages/                       one folder per route; the entry file is named after the folder
    ChapterPage/   TimelinePage/   MapPage/ (+ tiles/ from MapEditor)   EntitiesPage/
    StructurePage/ EnginePage/     SettingsPage/
  shell/                       router, modals, keyboard, TopBar, Shell (storyInfoStore moves to StoryModule)
  components/                  basic UI only (see §4)
  canvas/                      generic Scene engine (takes over Draw/MouseListener, see U14)
  utils/                       idFromTitle, hashColor (was color.ts + D15), coalesce
                               (deepEqual moves to @story/shared, see U17)
  test-utils/                  dom.ts, harness.tsx (from components/inputs/__tests__)
  dev/                         playgrounds, sampleStructure
```

Folder naming follows `CLAUDE.md` literally (decided, §9 Q2).

- A lowercase folder (`core/`, `modules/`, `features/`, `pages/`, `features/valueEditors/`, `features/git/`) holds several related things.
- An uppercase folder is one feature, and its primary export has exactly the folder's name: `ChapterPage/ChapterPage.tsx`, `GitModule/GitModule.ts`, `ImageEditor/ImageEditor.tsx`.
- Parts inside a page keep the same rule, for example `ChapterPage/PassageEditor/PassageEditor.tsx`. Helper groups stay lowercase, for example `ChapterPage/canvas/`.

**Imports stay relative; no path alias.** A Visualizer alias existed and was removed on purpose: `tsconfig.json:29` says _"Gone as of Phase 8: the Visualizer alias, and with it `vite-tsconfig-paths`"_ (commit `8d439f1`). Adding one back doesn't fit the build either:

- `yarn typecheck` checks the Visualizer through the root `tsconfig.json`, one program over every app. An alias in the Visualizer's own `tsconfig` has no effect there.
- An alias in `tsconfig.base.json` or the root `paths` applies to every app, so a bare `@/` would also resolve inside SinglePlayer and LandingPage.
- The moves are done with the IDE's "move file", which rewrites relative imports by itself.

If deep relative paths become a real problem later, the fallback is a scoped `@visualizer/*` in the root `paths`, `vite.config.ts` and the vitest project, recorded as a reversal of the Phase 8 decision.

---

## 3. Modules (typed server agents)

Each module is a folder with one primary class. It owns the requests, the response handling, the server state for its domain and its event subscription. React code reaches a module only through `useModules()`, never through an imported singleton or an `api` prop.

```
modules/GitModule/
  GitModule.ts      class GitModule: state (was GitStore), actions, start(): release
  gitApi.ts         createGitApi(request): the git slice of today's httpApi; TGitApi = ReturnType<…>
  gitMock.ts        createGitMock(ctx: TMockContext): TGitApi (was mockGitApi.ts)
  gitErrors.ts      git message table from api/errorMessage.ts:7-22
  gitSeed.ts        git part of mockData.ts (if any)
```

Rules shared by all modules:

- **API slice.** `xxxApi.ts` is a typed slice over the protocol `request`. Its type comes from `TRouteParams/TRouteBody/TRouteResponse`, so there are no hand-written signatures. This changes the call shape: today's `requestPasswordReset(email)` becomes `(params, body)`, as in `requestPasswordReset({ storyId }, { email })`. Each module PR updates its callers; callers that want a friendlier signature get it from the module class, not the slice. The ~72-method `TVisualizerApi` goes away, replaced by `TModules = { auth, story, chapters, … }`.
- **Mock.** `xxxMock.ts` must satisfy the same `TXxxApi`. It gets one shared `TMockContext` (`nextVersion`, `emit`, `markSaved`, `checkVersion`, `delay`, seed) from `core/mock`. `api/mock/index.ts` disappears, because `app/modules.ts` composes the mocks itself.
- **Story-write policy (decided, §9 Q3).** Today it is two lists of route names (`NOT_STORY_WRITES`, `NOT_MARKED_SAVED`) plus a `markSaved` flag in the mock. It becomes a **required `effect` field** on every non-GET route in `protocol/src/routes.ts`. `core/http/request.ts` and `core/mock/mockContext.ts` both read it, and the two lists are deleted.
- **Lifecycle.** Every module and every page store uses the same pattern: `start(): () => void`, made idempotent with a reference count. One helper in `core/events/Subscriptions.ts` combines subscribe, `onResync` and release, and replaces `RefCountedSubscription`, `offs[]` and `disposers[]` (D5).
- **Errors.** One shape: `loadError` and `saveError` of type `string | null`, writes return a `TWriteResult`, and stale conflicts are always `stale: { current } | null`, read through `isStaleError(e, guard)` (D6, D7).
- **MobX.** Always `makeAutoObservable(this, {}, { autoBind: true })`. Fields that should not be observable are excluded explicitly and kept to a minimum (D22).

| Module | API slice (current methods) | Takes over | Notes |
| ------ | --------------------------- | ---------- | ----- |
| **AuthModule** | login, logout, requestPasswordReset, getStoryAccess, health | `api/auth.ts` AuthStore, the `plainRequest` setup in `api/index.ts:21-29` | Owns the "probe on 401" logic and the re-login reconnect, written once (D21) |
| **StoryModule** | getStoryInfo, updateStoryInfo, getProject | `shell/storyInfoStore.ts` + the data half of `StorySettingsStore` | Single source of `storyInfo` for Map, Git, Settings and TopBar. `getProject` is shared by Entities, PassageIndex, ChapterGraph and Timeline. |
| **ChapterModule** | chapters, chapter characters, passages, triggers, chapter and timeline layout | Request code from ChapterGraphStore, TimelineStore, ChapterInfoEditorStore, PassageEditorStore, PassageIndex | Page stores keep only view state and call the module. Owns `chapter/passage/trigger/layout` events and the stale-payload guards `isChapterDto`, `isPassageDto`, `isTriggerDto`, `isLayoutDto`. |
| **EntitiesModule** | entities, catalog entries, references | `stores/EntityStore.ts` + the loader shared by EntityForm and CatalogForm (D4) | MapPageStore must go through this module instead of calling `api.*Entity` |
| **StructureModule** | structure, types, literals | `stores/StructureStore.ts` | Already clean; mostly a move. `useStructureStores` becomes `structure.start()` through the shared helper (D23). |
| **MapModule** | getMap, updateMap, deleteMap | Request and save code from MapPageStore and LocationEditorStore | Uses `core/AutoSaver` |
| **EngineModule** | getEngineSection, updateEngineSection | Request code from EngineEditorStore | Move `Topbar` TSX out of `mockEngineApi.ts` |
| **SourceModule** | getSource, updateSource | Requests from `SourceEditorStore` | The `NOT_MARKED_SAVED` exception lives here |
| **ImageModule** | getImage, uploadImage, deleteImage, generateImage, listImageFiles | API calls in `ImageEditor.tsx` and `useImageFiles.ts` | Brings image logic out of components |
| **GitModule** | 13 git methods | `git/GitStore.ts`, git error messages | Already clean; mostly a move |
| **AiModule** | AI methods + `aiEvents.ts` stream | `ai/AiStore.ts`, `AiSuggestStore`, `PassageIndex`, `aiMentions`, `aiToken`, `aiCommands`, AI error messages | `PassageIndex` depends on ChapterModule; give it `start(): release` before it can become per-mount (D5) |

Page stores (ChapterGraphStore, TimelineStore, MapPageStore, editor stores) stay in their page or feature folder. Their constructors take `{ modules, ui }`, where `ui: TStoreUi = { confirm, alert, notify, showReferences }`. That replaces the Timeline `deps` object, the Map `confirm`/`askDelete` options and Chapter's imported singletons (D10, D13, D14).

Pages create stores through one hook: `usePageStore(() => new XStore(...))`, which handles `start` and release on mount and unmount.

The Entities and Engine pages currently keep their stores in module-level `let`s so drafts survive leaving the page (`EnginePage.tsx:24-28`, `Entities/index.tsx:30-44`). Instead, they **ask before leaving** (§3.1), so their stores become ordinary per-mount stores.

### 3.1 Leave guard ("save before leaving?")

Today an unsaved draft is kept by different means on each page:

| Page | Today |
| ---- | ----- |
| Entities | Module singleton + all drafts persisted in session storage (`EntityFormStore.ts:293-347`), with an "unsaved" dot per entity |
| Engine | Module singleton |
| Passage, Chapter info | Session-storage drafts (D3) |
| Map | `beforeunload` only (`Map/index.tsx:21-28`) |
| Others | The draft is lost silently |

Replace all of that with one guard in the shell:

- **`shell/LeaveGuard.ts`.** `leaveGuard.register({ label, isDirty, save, discard, keeps })` returns an unregister function. `keeps(route)` says whether a target route still shows the same draft, for example the same entity. `features/resourceEditor` gets a `useLeaveGuard(source: IEditorSource)` hook, so every DraftResource editor registers with one line.
- **Router.** Every route change goes through the guard first. That covers `router.navigate`, side-menu links, top-bar links and the back button.
  - `router.navigate` asks before it sets the hash.
  - Most in-app links are plain `<a href={router.href(…)}>` (`SideMenuEntry`, `CatalogLink`, `MapBreadcrumbs`, …), which bypass `navigate`. One delegated `click` listener in the router catches clicks on same-document `#` links, calls `preventDefault()`, and goes through `navigate`.
  - Back and forward still arrive as an uncancellable `hashchange`. The router stores an increasing index in `history.state` on every entry it creates. On a guarded `hashchange` it computes the step from the index and undoes it with `history.go(-delta)`, asks, and repeats `history.go(delta)` if the user agrees.
  - **Don't** restore the old hash with `replaceState`. After a link click that gives `[A, A]`. After Back it writes B into A's entry, and the next Back skips A.
  - If no registered source is dirty, or `keeps(newRoute)` is true, navigation proceeds without a prompt.
- **The prompt.** One `modals.ask` dialog: "_\<label\>_ has unsaved changes" with **Save**, **Discard** and **Stay**.
  - **Save** runs `save()`. If the save fails (stale, invalid or still referenced), the user stays and sees the error in the editor. A stale conflict is never auto-resolved on the way out.
  - **Discard** calls `discard()` and navigates.
  - **Stay** cancels the navigation.
- **Reload and closing the tab.** One `beforeunload` handler in the guard replaces Map's own handler. Browsers show only their generic prompt there, so this case can't offer Save.
  - **Reload:** if the user goes ahead, the session-storage draft (§9 Q4) brings the edits back on the next load. It is cleared on a successful save or on Discard.
  - **Closing the tab:** `uiState` is `sessionStorage`, which dies with the tab, so the draft is lost. The browser prompt is the only protection here. This is accepted; see §9 Q4.
- **Switching inside a page counts as leaving.** Choosing another entity or engine section changes the route (`{ page: 'entities', kind, id }`, `{ page: 'engine', section }`), so the same prompt appears. Each page then holds **one** draft at a time. That matches Engine, Structure and Settings today, and removes the Entities multi-draft machinery:
  - the all-drafts map (`EntityFormStore.ts:293-347`), replaced by DraftResource `persistKey` for the current draft only;
  - `hasDraft` and the per-entity dot in `EntityList.tsx:47`;
  - the 10 passthrough getters.

  The remembered selection per entity kind (`SELECTION_KEY`, `:20-26`) is UI state, not a draft. It stays, through `core/uiState`.

---

## 4. `components/` cleanup

### Stays in `components/` (basic, reusable)

| Folder | Files |
| ------ | ----- |
| `buttons/` | ActionButton, AddButton, DeleteButton, HelpButton, RowActions, TooltipIconButton, ViewToggle (made the single toggle, D17) |
| `dialog/` | AppDialog, AlertDialog, ConfirmDialog, DialogButtons, HelpDialog, useDialogSubmit, **new `CreateDialog`** (D11) |
| `feedback/` | BulletList, EmptyState, ErrorAlert (with an optional `onRetry`; LoadErrorState is merged into it, D18), HintText, LoadingState, SaveStatus |
| `form/` | FormField, FormFields, FormSection, createFormInput, formProps, `Form*Input` (renamed `.ts`), TitleIdInput, useTitleId |
| `inputs/` | AutocompleteInput, Checkbox, ColorInput, DescriptionInput, NumberInput, RadioInput, SelectInput, SliderInput, StringListInput, SuggestionList, TextInput, inputTypes/Defaults/SlotProps, useBulletList + bulletList |
| `layout/` | ActionRow, CopyableText, InlineRow, MasterDetailPage, Panel, PanelSection, SectionTitle, SideDrawer, SideMenu, SideMenuEntry, Sidebar, SidebarHeading, SidebarMeta, SidebarOverlay, SidebarToolbar, SplitterHandle, useDragResize, UnsavedIndicator; `formLayout.ts` split into `FormPage`, `FormMeta`, `FormCenter` |
| `list/` | `useRowList` (from `hooks/`), a shared `SList` (D23) |
| `code/` | CodeEditor, CodeTextArea (generic CodeMirror widgets) |
| `Tooltip/` | the shared canvas tooltip that is currently duplicated (D20) |

Some basic inputs have only one consumer today (SliderInput, ColorInput, Checkbox, SuggestionList, SplitterHandle). They stay in `components/` because they have no domain knowledge and are clearly reusable.

### Moves out

| From `components/` | To |
| ------------------ | -- |
| `editors/ValueEditor`, `ArrayEditor`, `FunctionEditor`, `ObjectEditor/*`, `Form{Value,Array,Object,Function}Editor` | `features/valueEditors/` |
| `code/CodeFallback`, `CodeValue`, `MaybeCode*`, `FormMaybeCode*`, `maybeCodeProps` | `features/valueEditors/maybeCode/` |
| `inputs/DeltaTimeInput`, `TimeInput`, `TimeRangeInput`, `timeRange.ts` | `features/valueEditors/time/` |
| `editors/StructureEditor/*`, `FormStructureEditor`, `buttons/DescriptionToggleButton` | `features/StructureEditor/` (with `pages/Structure/DataTypeSection`) |
| `editors/ImageEditor`, `FormImageEditor`, `ImageDescriptionInput`, `GenerateImageButton`, `image*.ts`, `useImageFiles` | `features/ImageEditor/` (+ `download.ts`) |
| `code/SourceEditorDialog`, `SourceEditorStore`, `openSourceEditor` | `features/SourceEditorDialog/` |
| `layout/editorSource.ts`, `EditorHeader`, `SaveControls`, `feedback/ConflictAlert`, `Notices`, `DiagnosticsList`, `ReferenceList`, `form/FieldDiagnostics`, `dialog/ReferencesDialog`, `clearedReferences.ts` | `features/resourceEditor/` |
| `feedback/LoadErrorState` | merged into `ErrorAlert` |
| `inputs/__tests__/dom.ts`, `harness.tsx` | `test-utils/` |

---

## 5. Large files to split

| File (lines) | Split into |
| ------------ | ---------- |
| `pages/Map/MapPageStore.ts` (728) | `mapTypes.ts` (types and constants); `locationColors.ts` (uses `utils/hashColor`); `LocationsStore.ts` (location CRUD, placement, cascading delete across maps, `:487-711`); `MapViewport.ts` (camera, fit, viewport persistence, `:177-213,343-390`); `MapPageStore.ts` (orchestration only). Autosave uses `core/AutoSaver`. |
| `pages/Timeline/store/TimelineStore.ts` (596) | `timelineTypes.ts`; `timelineLayout.ts` (pure selectors: chapterY, connections, unplaced, `:119-188`); `TimelineUiState.ts` (toggles, camera, selection); `TimelineEdits.ts` (optimistic commit and rollback, `:385-507`); `TimelineStore.ts` (load, events, reconcile, create and delete through ChapterModule). `toastNotify` moves to `TStoreUi`. |
| `pages/Chapter/ChapterGraphStore.ts` (505) | `utils/coalesce.ts`; `ChapterLayoutSaver.ts` (on `core/AutoSaver`); `chapterActions.ts` (character and passage CRUD, `:428-495`); `ChapterGraphStore.ts` (data, selection). `ReferencedError` is replaced by `TWriteResult` + `ui.showReferences`. |
| `pages/Chapter/graph/ChapterGraphCanvas.tsx` (431, one `useEffect` from `:69` to `:400`) | A `ChapterGraphView.ts` class, the same pattern as `TimelineView` and `LocationsLayer`; `nodeStyles.ts` (`:32-56`); `graphTooltips.ts`. The component becomes a thin mount. |
| `pages/Timeline/canvas/TimelineView.ts` (466) | `timelineInput.ts` (wheel, axis keys, strip pan; uses a Scene zoom option instead of its own); `timelineShapes.ts` (sync and apply, `:204-354`); `timelineTooltips.ts`. `locationColor` moves to `utils/hashColor`. |
| `api/mockApi.ts` (873), `mockData.ts` (609), `mockStructureApi.ts` (506) | One `xxxMock.ts` + `xxxSeed.ts` per module on a shared `core/mock/mockContext.ts`. `mockInstances.ts` moves to `EntitiesModule`/`StructureModule`. |
| `components/editors/ImageEditor.tsx` (456) | `features/ImageEditor/`: `ImageEditor.tsx` (layout), `ImageEditorStore.ts` (load, upload, delete, generate through ImageModule), `ImagePreview.tsx`, `ImageActions.tsx`, `ImageFilePicker.tsx` |
| `pages/Entities/EntityFormStore.ts` (352) | Shrinks to about 120 lines. The multi-draft persistence (`:293-347`) is deleted because the leave guard replaces it (§3.1). The loader is shared with Catalog (D4). Drop the 10 passthrough getters (`:92-122`) and read `store.resource` directly, as CatalogFormStore does. |
| `canvas/Scene.ts` (646) | `SceneInput.ts` (pointer, wheel, keys), `SceneRenderLoop.ts` (DPR, resize, rAF), `Scene.ts` (shapes, hit testing, hooks). This prepares it to take over MapEditor's `Draw` and `MouseListener`. |
| `components/editors/StructureEditor/FieldTypePicker.tsx` (329) | `FieldTypePicker.tsx` + `fieldTypeOptions.ts` (option building) + `FieldTypeOption.tsx` |
| `pages/Timeline/index.tsx` (245) | `TimelinePage.tsx`, `TimelineControlBar.tsx`, `TimelineStage.tsx` |
| `pages/Entities/index.tsx` (172) | `EntitiesPage.tsx`, `EntityTabs.tsx` |
| `api/httpApi.ts` (258), `api/types.ts` (175) | Disappear into the per-module `xxxApi.ts` files + `core/http/request.ts` |

---

## 6. Unification tasks

| ID | Task | Fixes |
| -- | ---- | ----- |
| U1 | Extend `DraftResource` with `persistKey`, `mergeDraft` (shared "keep mine, take theirs for untouched fields") and one conflict API (`stale`, `reload`, `keepMine`, `discard`). Port ChapterInfoEditorStore, PassageEditorStore, LocationEditorStore and StorySettingsStore to it. Delete the inline `IEditorSource` adapter in `PassageEditor.tsx:52-58`. | D1, D2, D3 |
| U2 | Add a `SelectedResourceLoader` (load token, not-found, refresh on event) shared by EntityFormStore and CatalogFormStore | D4 |
| U3 | Add `core/events/Subscriptions` and the `start(): release` lifecycle everywhere. Fix the `PassageIndex` leak. | D5 |
| U4 | Add the missing DTO guards and replace every `e.current as …` with `isStaleError(e, guard)`. Replace inline `instanceof ApiError && e.isStale` with `failureOf` / `TWriteResult`. | D6 |
| U5 | One error and loading shape (`status`, `loadError`, `saveError`). One out-of-order guard (`epoch` from DraftResource, extracted to `core/latest.ts`). | D7 |
| U6 | Add `core/AutoSaver` (debounce, stale retry with a merge callback, `flush`, dispose) and use it in Map, ChapterGraph and Timeline. Add `core/persistedCamera` (camera saving with debounce) for all three canvases. | D8, D9 |
| U7 | Add `TStoreUi` (confirm, alert, notify, showReferences), created once in the shell and passed to page stores. Each feature keeps one `xxxDialogs.ts` and always uses `modals.ask` for "create and return the result". | D10, D13, D14 |
| U8 | Add `components/dialog/CreateDialog` and port the 9 create dialogs. They use `validateId` from `@story/shared` (moved there in phase 3, §9 Q1). | D11, D12 |
| U9 | Add `utils/hashColor(key, palette \| hsl)` and replace the 3 hash functions | D15 |
| U10 | Port the 6 hand-written `Form*Editor` wrappers and `FormDescriptionInput` to `createFormInput`. Allow `observer`/`memo` through an option if needed. | D16 |
| U11 | Make `ViewToggle` take `options: {value, icon, label}[]`. Replace `ObjectViewToggle` and the `FunctionEditor` toggle with it. Rename `useViewToggle` to a component or make it a real hook. | D17 |
| U12 | Merge `LoadErrorState` into `ErrorAlert` | D18 |
| U13 | Merge `SectionTitle`, `PanelSection` and `FormSection` into one `SectionHeader` with variants, and give `SidebarHeading` and `EditorHeader` a shared `TitleWithChip`. Low priority; do it after the moves. | D19 |
| U14 | **Canvas.** Turn the MapEditor tile drawing into a Scene draw hook (`scene.addDrawHook`, as `TimelineView.ts:110` already does) and the tile tools into a Scene interaction (as `MinimapInteraction`). Delete `Draw.ts`'s render loop and `MouseListener.ts`, and use one canvas in `MapCanvas`. Add an axis-constrained zoom option to Scene for the timeline. Use one shared canvas tooltip. Move `MapEditor/` into `pages/MapPage/tiles/`. | D20 |
| U15 | Open SSE and handle re-login in one place (AuthModule plus the shared stream helper). Share the event type guard. | D21 |
| U16 | Use one MobX setup (`makeAutoObservable` + autoBind) | D22 |
| U17 | Small fixes: `idFromTitle` uses the shared `capitalize`; `structure.start()` replaces the 3 inline start/release copies; one `SList`. Move `deepEqual` to `clients/shared/utils/src/deepEqual.ts`, export it from the package index, and add `__tests__/deepEqual.test.ts` (arrays, nested objects, `undefined` keys, `null`). Switch the 8 importers to `@story/shared`. Replace `stableJson` and JSON `same` with it (done with U1). | D23, §1.4 |
| U18 | Move `displayText` and `extractEdges` to `domain/passageText.ts`. Stop production code from importing `mockApi`. In phase 5, `app/modules.ts` loads the mocks with a dynamic `import()` only when `VITE_VISUALIZER_API === 'mock'`, so they leave the production bundle. | §1.1 |
| U19 | Add the leave guard (§3.1): `shell/LeaveGuard` + router integration + `useLeaveGuard` in `features/resourceEditor`. Register it in every DraftResource editor. Remove the Engine and Entities module singletons and the Entities multi-draft code, and fold Map's `beforeunload` into it. | D3, §3.1 |

---

## 7. Naming fixes (batch with the moves)

- Page entry files: `Map/index.tsx` → `MapPage/MapPage.tsx`, and the same for Timeline and Entities. `StorySettingsPage` becomes `SettingsPage`. All pages get the same subfolder layout:
  - `<Page>.tsx`
  - `<Page>Store.ts`
  - `canvas/` (where the page has one)
  - one subfolder per part, for example `PassageEditor/`, `CostField/` or `LocationEditor/`
  - `xxxDialogs.ts`
- Rename lowercase files that hold one export to the export's name or merge them with related files: `mapRoute.ts`, `entityFormProps.ts`, `graph/colors.ts` (replaced by `hashColor`), `newPassageOption.ts`, `passageKinds.ts`, `Chapter/dialogUtils.ts` (replaced by `validateId` from `@story/shared`).
- Move extra exports out of uppercase files: `MapPageStore`, `TimelineStore`, `TimelineView`, `ChapterGraphStore`, `Draw`, `TriggerShape`, `TimeStripShape`.
- Rename `.tsx` files without JSX to `.ts`. There are 20, listed by `grep -L '<' $(find src -name '*.tsx')`.
- Rename `MapEditor/components/Palette/List.tsx` to `PaletteList.tsx`.
- Move `Topbar` out of `mockEngineApi.ts`.
- Style cleanup: remove the remaining `as` and `!`, including the test helpers (typed `get<T>()` in `test-utils/dom.ts` removes most test casts). Replace `.catch(() => null)` with explicit result handling, or comment it where swallowing the error is intended.

---

## 8. Phases (order of work)

Each phase is one PR, or a few, and is green on typecheck, tests and lint before the next one starts.

| Phase | Content | Risk |
| ----- | ------- | ---- |
| **0. Tooling** | Move test helpers to `test-utils/`. No path alias (§2). Layer lint: see the note below the table. | Low |
| **1. Pure moves: components** | §4 moves; `MapEditor/` → `pages/Map/tiles/` (it becomes `pages/MapPage/tiles/` with the page rename in phase 2); root files → `utils/`, `domain/`, `app/`; `hooks/` removed; `.tsx` → `.ts` renames. No behaviour changes. | Low (mechanical, done with the IDE's "move file") |
| **2. Pure moves: pages** | Page folder and entry renames (§7); `ChapterInfoForm/` → `features/ChapterInfoForm/`, `DataTypeSection` → `features/StructureEditor/`; `git/` UI → `features/git/`, `ai/` UI → `features/AiSidebar/` | Low |
| **3. Shared helpers** | U18, U9, U17 (`deepEqual` → `@story/shared`), `domain/diagnostics.ts`. ID rules → `@story/shared` (§9 Q1): switch the server's `assertId` and all client dialogs to them, with tests. This is a bug fix and only touches validation. | Low |
| **3b. Route `effect`** | Add the required `effect` to non-GET routes in `protocol/src/routes.ts` (§9 Q3). Make `httpApi` and `mockApi` read it, and delete `NOT_STORY_WRITES` and `NOT_MARKED_SAVED`. This lands before phase 5, so the module split never copies the lists. | Low–medium (the server and other clients recompile; check that the git badge doesn't refresh after git actions and that an `updateSource` save still reloads open forms) |
| **4. Core infrastructure** | `core/http`, `core/events/Subscriptions`, `core/AutoSaver`, `core/mock/mockContext`; U3, U4, U15, U16 | Medium (lifecycle and event behaviour; covered by store tests) |
| **5. Modules** | Build `app/modules.ts` + `useModules()`. Migrate one module per PR, cleanest first: Git → Structure → Entities → Ai → Story/Auth → Engine → Source → Image → Map → Chapter. Each PR adds `xxxApi.ts` + `xxxMock.ts` + the module class, switches callers, and deletes those methods from `TVisualizerApi`, `httpApi` and `mockApi`. The last PR deletes `api/types.ts`, `httpApi.ts`, `mockApi.ts` and `context.ts`. | Medium–high (Chapter and Map are the big ones) |
| **6. Editor stores** | U1, U2, U5; port the four hand-rolled editors to DraftResource. U19 (leave guard), then remove the Engine and Entities singletons and the Entities multi-draft code. | Medium (test leaving by link, by side menu, by back button, and by reload) |
| **7. Page stores** | U6, U7; split MapPageStore, TimelineStore and ChapterGraphStore (§5); `usePageStore` | Medium–high |
| **8. Canvas** | Scene split; U14 (MapEditor onto Scene, Timeline zoom option, ChapterGraphView class) | High (interaction behaviour; test by hand in `canvas/playground` and on every page) |
| **9. UI unification** | U8 (CreateDialog), U10, U11, U12, U13; ImageEditor split | Low–medium |
| **10. Enforce** | Add the remaining layer zones (all at error). Remove the remaining `as` and `!`, except the allowed ones listed below. | Low |

**Layer lint.** The repo already runs `import/no-restricted-paths` at error, with the repo-wide zones in `boundaryZones` (`eslint.config.js:162`).

- Don't add a second `import/no-restricted-paths` block for `clients/Visualizer/**`. Flat config replaces rule options instead of merging them, so that block would silently drop the repo-wide zones for every Visualizer file, and a "warn" level can't be set per zone.
- Instead, add the Visualizer zones to `boundaryZones`, a layer at a time, as soon as the layer is clean. The layers that are clean after the moves (`components → utils`, `canvas → utils`, `core, domain → utils`) go in with phases 1–3. The rest follow their phases, and phase 10 adds the last ones.

**Allowed `as` casts after phase 10.** A cast stays only where TypeScript can't express the type without runtime validation, with a comment saying why:

- `core/http/request.ts`: `res.json() as TRouteResponse<R>`;
- `core/uiState.ts`: `JSON.parse(raw) as T`;
- generic emitter plumbing in `canvas/Emitter.ts`, unless a typed map removes it.

Everything else, including the `PassageEditorStore` record casts and all stale payloads, is narrowed with guards.

### Allowed dependencies between layers (enforced layer by layer, complete in phase 10)

```
app → shell, pages, features, modules, components, core, domain, utils
pages → features, modules (types and useModules), shell (router, modals, keyboard), components, canvas, core, domain, utils
features → lower features (see below), modules (types and useModules), shell (router, modals, keyboard), components, core, domain, utils
modules → core, domain, utils, @story/protocol        (no React, no components)
components → utils                                     (no modules, no domain, no api)
canvas → utils
core, domain → utils
```

Pages and features import `router`, `modals` and `keyboard` today (about 40 files), so `shell` is listed for them. They never import `Shell`, `TopBar` or the other shell views.

Features depend on each other, so a feature may import only features below it in this order (lowest first). The order matches today's imports:

1. `resourceEditor`
2. `StructureEditor`: `DataTypeSection` uses `FieldDiagnostics`
3. `valueEditors`: `ObjectEditor/AddFieldRow` uses `FieldTypePicker`
4. `ImageEditor`: uses `CodeFallback`
5. `ChapterInfoForm`, `SourceEditorDialog`, `git`, `AiSidebar`: use any of the above

The lint rule expresses this as one zone per feature that forbids the features above it, so a cycle can't come back.

---

## 9. Decisions (2026-11-27)

All the open questions are decided. Below is each decision and why, so later phases don't reopen them.

### Q0. `deepEqual` → `@story/shared`

`clients/shared/utils/src/deepEqual.ts` is exported from the package index and has its own test (U17, phase 3). The serialising comparisons (`stableJson` and JSON `same`) are replaced with it.

### Q0b. The Entities and Engine pages ask before leaving

There is one leave guard for the whole app (§3.1, U19, phase 6). Each page holds one draft at a time. The Engine and Entities module singletons are removed, along with the Entities multi-draft code.

### Q1. ID rules → `@story/shared`

The four client regexes didn't match the server, and two of them were bugs:

| Where | Old client rule | Problem |
| ----- | --------------- | ------- |
| Entities, Map locations | `/^[a-z][A-Za-z0-9_]*$/` | none (same as the server) |
| Chapter: add character or passage (`dialogUtils.ts:1`) | `/^[A-Za-z_][A-Za-z0-9_]*$/` | accepts `Hero` and `_temp`, which the server rejects with 400 |
| Timeline: add chapter or trigger (`AddTimelineItemDialog.tsx:14`) | `/^[a-zA-Z][a-zA-Z0-9]*$/` | accepts `Intro` (rejected by the server); refuses `my_chapter` (accepted by the server) |
| Structure: catalog name (`CreateClassDialog.tsx:24`) | `/^[a-z][A-Za-z0-9]*$/` | none (same as the server's catalog rule) |

The server rule is the real one:

- IDs become identifiers and file names in the story source.
- Passage IDs are `<chapter>-<character>-<local>`, which is why `-` is forbidden.
- `chapterFile()` (`server/src/project/story.ts:93`) treats a non-matching chapter ID as "not found".

The server already depends on `@story/shared`.

**Implementation (phase 3):**

- `clients/shared/utils/src/ids.ts` already holds the `TPassageId` types. Add to it:
  - `ID_RE = /^[a-z][A-Za-z0-9_]*$/`;
  - `CATALOG_NAME_RE = /^[a-z][A-Za-z0-9]*$/`;
  - `validateId(id): TIdProblem | null`, where `TIdProblem = 'required' | 'dash' | 'format'`.
- Add tests in `clients/shared/utils/__tests__/ids.test.ts`.
- Server:
  - `server/src/project/story.ts:30` (`ID_RE`, `assertId`) and `server/src/json/mapStore.ts:13` import `ID_RE` from `@story/shared`.
  - `server/src/project/writers/structure.ts:62` imports `CATALOG_NAME_RE`.
- Client:
  - Remove the local regexes from `Chapter/dialogUtils.ts`, `AddTimelineItemDialog.tsx`, `Entities/entityFields.ts`, `Map/MapPageStore.ts:56` and `CreateClassDialog.tsx`.
  - Messages are mapped from `TIdProblem` in one place, `components/dialog/idMessages.ts`, next to `CreateDialog`. It must live in `components/`, because components may not import features (§8).
  - Keep the special message for `-`, because users try `my-chapter`.

### Q2. Folder = primary export name

The layout is `pages/ChapterPage/ChapterPage.tsx`, `modules/GitModule/GitModule.ts` and `features/ImageEditor/ImageEditor.tsx`. Folders that hold several related exports are lowercase (`features/valueEditors/`, `features/git/`). §2 and §7 already use this. `CLAUDE.md` needs no change.

### Q3. A required `effect` on every non-GET route

In `protocol/src/routes.ts`, change `TStoryRouteDef` so that every non-GET route declares:

The values describe **what the client does after the call**, not whether files change. `gitPull`, `gitCheckout` and `gitDiscard` do rewrite story files, but the server announces that itself (`GitService.ts:212,230,244` call `reloader.afterBulkRewrite`), so the client must not fire its own write notification.

```ts
type TRouteEffect =
    | 'story'           // client edit of story files: notify writers (git badge, AI index), drop our own SSE echo
    | 'story-unmarked'  // as 'story', but the echo must reach open forms (updateSource rewrites whole files)
    | 'none';           // no client write notification: git (the server broadcasts its own rewrites), AI chat, auth

| { method: Exclude<THttpMethod, 'GET'>; path: `/${string}`; access: 'write'; effect: TRouteEffect }
```

- **Compile-time check.** The field is required, so a new route can't compile without a decision.
- **Types to change.**
  - `TStoryRouteDef` (`routes.ts:117-119`).
  - The `satisfies` type of `GLOBAL_ROUTES`.
  - `TRouteDef` and the return type of `routeDef()` (`routes.ts:115,255`), as a union where non-GET routes carry `effect`, so readers get it without a cast.
- **Initial values.**
  - The 18 routes in `NOT_STORY_WRITES` become `'none'`.
  - `updateSource` becomes `'story-unmarked'`.
  - Every other non-GET story route becomes `'story'`.
  - Every non-GET route in `GLOBAL_ROUTES` becomes `'none'`: `login`, `logout`, `requestPasswordReset`, `resetPassword`, `createStory` and `importStory`.
- **Readers.** `core/http/request.ts` reads `routeDef(route).effect` instead of the two lists, and `core/mock/mockContext.ts` reads the same value instead of the per-call `markSaved` flag (`mockApi.ts:201`).
- **No server test on `effect`.** The server sends story events for git `'none'` routes too (bulk rewrite), so "the server emits story events exactly for `'story'` routes" is false. The check is client-side: `api.test.ts` already tests `onSaved` (`:307-328`). Phase 3b adds the same for `onStoryWrite`, one route per `effect` value.
- **When.** Phase 3b, before the module split, so no module ever copies the lists.

### Q4. Keep session-storage drafts, cleared on save

The leave guard and session-storage drafts complement each other:

- The guard handles leaving inside the app.
- Session storage keeps a draft across a reload, or across the user confirming the browser's leave prompt on a reload. `sessionStorage` dies with the tab, so closing the tab or opening the story in a new tab does not bring the draft back. That is accepted: `localStorage` would need expiry and cross-tab handling, which this plan does not take on.

**Implementation (U1, phase 6):**

- **Where it lives.** `DraftResource` gets a `persistKey?: string` option, and `core/DraftResource/draftStorage.ts` stores `{ baseVersion, draft }` under `uiState` key `draft:<persistKey>`.
- **When it is written.** On every draft change, throttled. Nothing is stored while the draft equals the base (`deepEqual`).
- **When it is cleared:**
  - after a **successful save**;
  - when the user chooses **Discard**, in the editor or in the leave prompt;
  - when the draft becomes equal to the base again.

  A failed save (stale or invalid) keeps the draft.
- **When it is restored.**
  - On load, a stored draft whose `baseVersion` matches the current version is restored as it is.
  - If the version moved on and **no field was changed on both sides**, it is rebased with `mergeDraft` ("keep mine, take theirs for untouched fields"). The editor then shows "Restored unsaved changes", with Discard available.
  - If any field was changed both in the draft and on the server, the draft is loaded **with the stale conflict shown** (`stale: { current }`), as Entities does today (`EntityFormStore.ts:301-303`). An automatic "keep mine" here would overwrite the server's change on the next save without asking, which breaks the rule that a stale conflict is never auto-resolved (§3.1).
  - So `mergeDraft` returns the list of fields changed on both sides, and the caller decides.
- **Where it is used.** PassageEditor (`passage:<id>`) and ChapterInfo (`chapter-info:<id>`) switch to it, replacing their hand-written code (D3).
  - Entities keeps reload survival for its current draft (`entity:<kind>/<id>`) instead of the old all-drafts map. That map is unnecessary now that the guard allows one draft at a time.
  - The other DraftResource editors (Catalog, Structure, Engine, Location, Settings) get it by passing a key. Turning it on is a one-line change per editor; the default is on for all of them, for consistent behaviour.
