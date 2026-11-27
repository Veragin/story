import { useEffect } from 'react';
import { styled, Tab, Tabs } from '@mui/material';
import { capitalize } from '@story/shared';
import { observer } from 'mobx-react-lite';
import type { TEntityKind } from '@story/protocol';
import { storyEvents } from '../../api';
import { useModules } from '../../app/useModules';
import type { TModules } from '../../app/useModules';
import { MasterDetailPage } from '../../components/layout/MasterDetailPage';
import { PageContainer, router } from '../../shell';
import { CatalogEntryForm } from './CatalogEntryForm';
import { CatalogFormStore } from './CatalogFormStore';
import { CatalogList } from './CatalogList';
import { EntityFormStore } from './EntityFormStore';
import { EntityForm } from './EntityForm';
import { EntityList } from './EntityList';

type TProps = {
    kind?: TEntityKind;
    catalog?: string;
    id?: string;
};

const KINDS: { kind: TEntityKind; label: () => string }[] = [
    { kind: 'characters', label: () => _('Characters') },
    { kind: 'locations', label: () => _('Locations') },
    { kind: 'npcs', label: () => _('NPCs') },
    { kind: 'items', label: () => _('Items') },
];

let store: EntityFormStore | null = null;
let catalogStore: CatalogFormStore | null = null;

// module-level so switching tabs keeps the selection and drafts
const getEntityFormStore = ({ entities }: TModules) =>
    (store ??= new EntityFormStore({ entities, events: storyEvents }));

const getCatalogFormStore = ({ entities }: TModules) =>
    (catalogStore ??= new CatalogFormStore({ entities, events: storyEvents }));

const catalogTab = (catalog: string) => `catalog:${catalog}`;

export const EntitiesPage = observer(({ kind, catalog, id }: TProps) => {
    const modules = useModules();
    const { structure } = modules;
    const s = getEntityFormStore(modules);
    const c = getCatalogFormStore(modules);

    useEffect(() => {
        const releaseStructure = structure.start();
        const dispose = s.start();
        const disposeCatalogs = c.start();
        void s.refreshSelected();
        void c.refreshSelected();
        return () => {
            disposeCatalogs();
            dispose();
            releaseStructure();
        };
    }, [s, c, structure]);

    useEffect(() => {
        if (catalog) {
            void c.show(catalog, id);
            return;
        }
        if (!kind) {
            router.navigate(
                { page: 'entities', kind: s.kind, id: s.lastIdOf(s.kind) },
                { replace: true }
            );
            return;
        }
        void s.show(kind, id);
    }, [s, c, kind, catalog, id]);

    const current = catalog ? catalogTab(catalog) : (kind ?? s.kind);
    const catalogType = structure.types.find(
        (type) => type.catalog?.name === catalog
    );
    const kindLabel =
        KINDS.find((k) => k.kind === s.kind)?.label() ?? capitalize(s.kind);
    const tabs = [
        ...KINDS.map((k) => ({
            value: k.kind,
            label: k.label(),
            href: router.href({
                page: 'entities',
                kind: k.kind,
                id: s.lastIdOf(k.kind),
            }),
        })),
        ...structure.storyClasses.flatMap(({ catalog: ref }) =>
            ref
                ? [
                      {
                          value: catalogTab(ref.name),
                          label: capitalize(ref.name),
                          href: router.href({
                              page: 'catalog',
                              catalog: ref.name,
                              id: c.lastIdOf(ref.name),
                          }),
                      },
                  ]
                : []
        ),
    ];

    return (
        <PageContainer>
            <MasterDetailPage
                header={
                    <SKinds
                        value={
                            tabs.some((tab) => tab.value === current)
                                ? current
                                : false
                        }
                        textColor="inherit"
                        indicatorColor="primary"
                    >
                        {tabs.map((tab) => (
                            <Tab
                                key={tab.value}
                                value={tab.value}
                                label={tab.label}
                                href={tab.href}
                            />
                        ))}
                    </SKinds>
                }
                list={
                    catalog ? (
                        <CatalogList
                            store={c}
                            structure={structure}
                            catalog={catalog}
                            type={catalogType}
                        />
                    ) : (
                        <EntityList
                            store={s}
                            structure={structure}
                            title={kindLabel}
                        />
                    )
                }
            >
                {catalog ? (
                    <CatalogEntryForm store={c} type={catalogType} />
                ) : (
                    <EntityForm store={s} structure={structure} />
                )}
            </MasterDetailPage>
        </PageContainer>
    );
});

const SKinds = styled(Tabs)`
    flex: 0 0 auto;
    min-height: 40px;
    border-bottom: 1px solid ${({ theme }) => theme.palette.divider};
    background: ${({ theme }) => theme.palette.background.paper};
    & .MuiTab-root {
        min-height: 40px;
        text-transform: none;
    }
`;
