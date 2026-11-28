import { readdirSync } from 'node:fs';
import js from '@eslint/js';
import globals from 'globals';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

// shared → types → { ui, core } → data → services. `types ⇄ data` and `core → data` are allowed
// here because they are type-only (the latter enforced by `no-restricted-imports` below).
const SERVER = 'server';
const PROTOCOL = 'protocol';
const SERVICES = ['clients/SinglePlayer', 'clients/Visualizer', 'clients/LandingPage', 'clients/MultiEngine', SERVER];

// globs only: a zone mixing globs and plain paths flags every import in its target
const tree = (dir) => `./${dir}/**`;

const zone = (target, from, message) => ({ target, from, message });

const PACKAGE_DIRS = {
    types: 'stories/*/types',
    data: 'stories/*/data',
    shared: 'clients/shared/utils',
    ui: 'clients/shared/ui',
    core: 'clients/shared/core',
    storyLoader: 'clients/shared/storyLoader',
};
const pkg = (name) => tree(PACKAGE_DIRS[name]);

const packagesExcept = (...allowed) =>
    Object.keys(PACKAGE_DIRS)
        .filter((p) => !allowed.includes(p))
        .map(pkg);

const services = (list = SERVICES) => list.map(tree);
const servicesAndProtocol = () => [...services(), tree(PROTOCOL)];

const VISUALIZER_SRC = 'clients/Visualizer/src';
const VISUALIZER_DIR = new URL(`./${VISUALIZER_SRC}/`, import.meta.url);

// an entry names a folder, or a single file when it has an extension
const isVisualizerFile = (entry) => /\.tsx?$/.test(entry);

const visualizerZone = (layer, allowed) => ({
    ...zone(
        tree(`${VISUALIZER_SRC}/${layer}`),
        tree(VISUALIZER_SRC),
        `${VISUALIZER_SRC}/${layer}/ may import only ${allowed.map((l) => (isVisualizerFile(l) ? l : `${l}/`)).join(', ')} from the Visualizer.`
    ),
    // matched against absolute import paths, unlike `target` and `from`
    except: [layer, ...allowed].map((l) => `**/${VISUALIZER_SRC}/${isVisualizerFile(l) ? l : `${l}/**`}`),
});

// the test files of a layer get these zones instead (see the override below `boundaryZones`)
const VISUALIZER_TEST_ZONES = new Map();

const visualizerLayer = (layer, allowed, testsMayAlso = []) => {
    const productionZone = visualizerZone(layer, allowed);
    if (testsMayAlso.length > 0) {
        VISUALIZER_TEST_ZONES.set(productionZone, visualizerZone(layer, [...allowed, ...testsMayAlso]));
    }
    return productionZone;
};

// UI tests run against the whole mock backend (app/mockBackend, test-utils/mockModules) and the dev sample data
const UI_TESTS_MAY_ALSO = ['app', 'test-utils', 'dev'];

// the React contexts AppProviders fills in; the rest of app/ is the composition root
const APP_CONTEXTS = ['app/useModules.ts', 'app/timeManager.ts'];

// import/no-restricted-paths can't tell `import type` apart, so modules/ is allowed whole
const UI_LAYER_DEPENDENCIES = ['modules', ...APP_CONTEXTS, 'shell', 'components', 'core', 'domain', 'utils'];

// lowest first: a feature may import only the features in the groups below its own
const VISUALIZER_FEATURE_ORDER = [
    ['resourceEditor'],
    ['StructureEditor'],
    ['valueEditors'],
    ['ImageEditor'],
    ['ChapterInfoForm', 'SourceEditorDialog', 'git', 'AiSidebar'],
];

const visualizerFolders = (dir) =>
    readdirSync(new URL(`${dir}/`, VISUALIZER_DIR), { withFileTypes: true })
        .filter((e) => e.isDirectory() && e.name !== '__tests__')
        .map((e) => e.name);

const unorderedFeatures = visualizerFolders('features').filter((f) => !VISUALIZER_FEATURE_ORDER.flat().includes(f));
if (unorderedFeatures.length > 0) {
    throw new Error(`Add ${unorderedFeatures.join(', ')} to VISUALIZER_FEATURE_ORDER in eslint.config.js.`);
}

const visualizerFeatureZones = VISUALIZER_FEATURE_ORDER.flatMap((group, rank) =>
    group.map((feature) =>
        visualizerLayer(
            `features/${feature}`,
            [
                ...VISUALIZER_FEATURE_ORDER.slice(0, rank)
                    .flat()
                    .map((f) => `features/${f}`),
                ...UI_LAYER_DEPENDENCIES,
            ],
            UI_TESTS_MAY_ALSO
        )
    )
);

// one zone per page, so a page can't import another page
const visualizerPageZones = visualizerFolders('pages').map((page) =>
    visualizerLayer(`pages/${page}`, ['features', 'canvas', ...UI_LAYER_DEPENDENCIES], UI_TESTS_MAY_ALSO)
);

const VISUALIZER_SHELL_VIEWS = [
    'Shell.tsx',
    'TopBar.tsx',
    'AiButton.tsx',
    'GitButton.tsx',
    'LoginPrompt.tsx',
    'LeaveDialog.tsx',
];

const boundaryZones = [
    zone(
        pkg('shared'),
        packagesExcept('shared'),
        '@story/shared is the bottom of the layering and may not import any other @story package.'
    ),

    zone(
        pkg('types'),
        packagesExcept('shared', 'data', 'core', 'types'),
        'types/ may import only @story/shared (and @story/data, @story/core type-only).'
    ),

    zone(
        pkg('ui'),
        packagesExcept('shared', 'types', 'ui'),
        'ui/ may import only @story/shared, @story/types and @story/protocol — it must not reach into the runtime (core) or the story (data).'
    ),

    zone(
        pkg('core'),
        packagesExcept('shared', 'types', 'data', 'core'),
        'core/ is headless and may not import @story/ui.'
    ),

    zone(
        pkg('data'),
        packagesExcept('shared', 'types', 'core', 'data', 'ui'),
        'data/ may not import @story/story-loader.'
    ),
    // the Topbar is the story's only UI, so data/engine/ alone may import @story/ui
    zone(
        [`./${PACKAGE_DIRS.data}/*`, `./${PACKAGE_DIRS.data}/!(engine)/**`],
        pkg('ui'),
        'data/ may import @story/ui only in data/engine/.'
    ),

    // its tests run the example story, so they hand it @story/core as a host module
    zone(
        pkg('storyLoader'),
        packagesExcept('shared', 'core', 'storyLoader'),
        '@story/story-loader may import only @story/shared (the story reaches the rest through its host modules).'
    ),

    zone(
        pkg('types'),
        servicesAndProtocol(),
        'types/ is author-edited and must never import from a service (the clients, the server) or the protocol.'
    ),
    zone(
        pkg('data'),
        servicesAndProtocol(),
        'data/ is author-edited and must never import from a service (the clients, the server) or the protocol.'
    ),

    ...['shared', 'core', 'storyLoader'].map((p) =>
        zone(
            pkg(p),
            servicesAndProtocol(),
            `@story/${p} is a shared package and may not import from a service or the protocol — the dependency arrow points the other way.`
        )
    ),
    // the shared story form validates against the protocol's limits and DTOs
    zone(
        pkg('ui'),
        services(),
        '@story/ui is a shared package and may not import from a service — the dependency arrow points the other way.'
    ),

    ...SERVICES.flatMap((target) =>
        SERVICES.filter((s) => s !== target).map((other) =>
            zone(
                tree(target),
                tree(other),
                `${target}/ must not import from ${other}/ — no service may depend on another service. Share it through @story/protocol or a package.`
            )
        )
    ),

    zone(tree(PROTOCOL), services(), 'protocol/ is the client/server contract and may not import any service code.'),
    zone(
        tree(PROTOCOL),
        packagesExcept('shared', 'types'),
        'protocol/ may import only @story/shared (and @story/types, type-only).'
    ),
    zone(
        tree('clients/LandingPage'),
        [pkg('data'), pkg('types'), pkg('core')],
        'clients/LandingPage may import only @story/protocol, @story/ui and @story/shared — it talks to the server over HTTP and never imports a story.'
    ),
    // the server reads the story as source text; importing it would run it
    zone(
        tree(SERVER),
        [pkg('data'), pkg('core'), pkg('ui')],
        `${SERVER} reads data/ as source and must not import @story/data, @story/core or @story/ui.`
    ),

    visualizerLayer('canvas', ['utils']),
    visualizerLayer('core', ['utils']),
    visualizerLayer('domain', ['utils']),
    visualizerLayer('modules', ['core', 'domain', 'utils'], ['app', 'test-utils']),
    visualizerLayer('components', ['utils'], ['test-utils']),
    ...visualizerFeatureZones,
    ...visualizerPageZones,
    zone(
        ['features', 'pages', 'dev'].map((layer) => tree(`${VISUALIZER_SRC}/${layer}`)),
        VISUALIZER_SHELL_VIEWS.map((view) => `./${VISUALIZER_SRC}/shell/${view}`),
        `Features, pages and dev/ may use the shell's services (router, modals, keyboard, …) but not its views (${VISUALIZER_SHELL_VIEWS.join(', ')}).`
    ),
    visualizerLayer(
        'shell',
        ['app/useModules.ts', 'pages', 'features', 'modules', 'components', 'canvas', 'core', 'domain', 'utils', 'dev'],
        ['test-utils']
    ),
    visualizerLayer('dev', ['features', 'components', 'domain', 'utils']),
    visualizerLayer('test-utils', ['app', 'shell', 'modules', 'core', 'domain', 'dev', 'utils']),
];

// the template lies under the server but is a story, so it gets a story's zones
const templateZones = [
    zone(
        tree(`${SERVER}/template`),
        [
            pkg('ui'),
            tree('stories'),
            tree(PROTOCOL),
            ...services(SERVICES.filter((s) => s !== SERVER)),
            ...['src', '__tests__'].map((p) => tree(`${SERVER}/${p}`)),
        ],
        'The story template is a story: it may import only @story/shared, @story/core and its own types/ and data/ — no @story/ui, no service, no other story.'
    ),
];

export default tseslint.config(
    { ignores: ['dist', '**/dist/**', '**/dist-standalone/**', 'node_modules'] },
    {
        // the typescript resolver maps `@story/*` to source paths so the repo-relative zones match
        files: ['**/*.{ts,tsx}'],
        plugins: { import: importPlugin },
        settings: {
            'import/resolver': {
                typescript: { project: './tsconfig.json' },
            },
        },
        rules: {
            'import/no-restricted-paths': ['error', { basePath: import.meta.dirname, zones: boundaryZones }],
        },
    },
    {
        files: [`${VISUALIZER_SRC}/**/__tests__/**`, `${VISUALIZER_SRC}/**/*.test.{ts,tsx}`],
        rules: {
            'import/no-restricted-paths': [
                'error',
                {
                    basePath: import.meta.dirname,
                    zones: boundaryZones.map((z) => VISUALIZER_TEST_ZONES.get(z) ?? z),
                },
            ],
        },
    },
    {
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            ecmaVersion: 2020,
            globals: globals.browser,
            parserOptions: {
                // configs are outside every tsconfig's `include`
                projectService: {
                    allowDefaultProject: ['*.config.ts', '*/*.config.ts', '*/*/*.config.ts', 'vitest.workspace.ts'],
                },
                tsconfigRootDir: import.meta.dirname,
            },
        },
        plugins: {
            'react-hooks': reactHooks,
            'react-refresh': reactRefresh,
        },
        rules: {
            ...reactHooks.configs.recommended.rules,
            'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
            'require-await': 'error',
            '@typescript-eslint/require-await': 'error',
            'no-return-await': 'off',
            'no-throw-literal': 'error',
            '@typescript-eslint/no-floating-promises': ['error'],
        },
    },
    {
        // a runtime story import would pull `data/` into Vite's graph and full-reload on every edit
        files: ['clients/Visualizer/**/*.{ts,tsx}'],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: ['@story/data', '@story/core'].map((name) => ({
                        name,
                        allowTypeImports: true,
                        message: `clients/Visualizer must not import ${name} at runtime — load story data through src/modules. \`import type\` is fine.`,
                    })),
                    patterns: [
                        {
                            group: ['@story/data/*', '@story/core/*'],
                            allowTypeImports: true,
                            message:
                                'clients/Visualizer must not import the story at runtime — load it through src/modules. `import type` is fine.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['clients/Visualizer/**/*.{ts,tsx}'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: '@emotion/styled',
                            message:
                                'clients/Visualizer styles with `styled` from @mui/material, which is typed against the theme.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['clients/SinglePlayer/src/**/*.{ts,tsx}'],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: ['@story/data', '@story/types'].map((name) => ({
                        name,
                        allowTypeImports: true,
                        message: `SinglePlayer/src must not import ${name} at runtime — the story is loaded by \`loadStory\` and reached through the engine (\`engine.storyModule\`). \`import type\` is fine.`,
                    })),
                    patterns: [
                        {
                            group: ['@story/data/*', '@story/types/*'],
                            allowTypeImports: true,
                            message:
                                'SinglePlayer/src must not import the story at runtime — it is loaded by `loadStory`. `import type` is fine.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: ['clients/shared/core/src/**/*.ts'],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: [
                        {
                            name: '@story/data',
                            allowTypeImports: true,
                            message:
                                'core/src must not import @story/data at runtime — read the story through `engine.storyModule` (TStoryModule). `import type` is fine.',
                        },
                    ],
                    patterns: [
                        {
                            group: ['@story/data/*'],
                            allowTypeImports: true,
                            message:
                                'core/src must not import the story at runtime — read it through `engine.storyModule` (TStoryModule). `import type` is fine.',
                        },
                    ],
                },
            ],
        },
    },
    {
        files: [`${PACKAGE_DIRS.types}/**/*.ts`, `${SERVER}/template/types/**/*.ts`],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: ['@story/data', '@story/core'].map((name) => ({
                        name,
                        allowTypeImports: true,
                        message: `types/ must not import ${name} at runtime. \`import type\` is fine.`,
                    })),
                },
            ],
        },
    },
    {
        files: [`${SERVER}/template/**/*.ts`],
        settings: {
            'import/resolver': {
                typescript: { project: `./${SERVER}/template/tsconfig.json` },
            },
        },
        rules: {
            'import/no-restricted-paths': ['error', { basePath: import.meta.dirname, zones: templateZones }],
        },
    },
    {
        // `{}` data types: the server generates `export type T<Id>Data = {}` into every story
        files: [`${SERVER}/template/**/*.ts`, `${PACKAGE_DIRS.data}/**/*.ts`],
        rules: {
            '@typescript-eslint/no-empty-object-type': 'off',
        },
    }
);
