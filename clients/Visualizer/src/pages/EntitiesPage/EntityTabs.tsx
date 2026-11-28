import { styled, Tab, Tabs } from '@mui/material';
import { capitalize } from '@story/shared';
import { observer } from 'mobx-react-lite';
import type { TEntityKind } from '@story/protocol';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { router } from '../../shell';
import type { CatalogFormStore } from './CatalogFormStore';
import type { EntityFormStore } from './EntityFormStore';
import { ENTITY_KINDS } from './entityFields';

type TProps = {
    kind: TEntityKind;
    catalog?: string;
    entityStore: Pick<EntityFormStore, 'lastIdOf'>;
    catalogStore: Pick<CatalogFormStore, 'lastIdOf'>;
    structure: Pick<StructureModule, 'storyClasses'>;
};

const catalogTab = (catalog: string) => `catalog:${catalog}`;

export const EntityTabs = observer(
    ({ kind, catalog, entityStore, catalogStore, structure }: TProps) => {
        const current = catalog ? catalogTab(catalog) : kind;
        const tabs = [
            ...ENTITY_KINDS.map((k) => ({
                value: k.kind,
                label: k.label(),
                href: router.href({
                    page: 'entities',
                    kind: k.kind,
                    id: entityStore.lastIdOf(k.kind),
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
                                  id: catalogStore.lastIdOf(ref.name),
                              }),
                          },
                      ]
                    : []
            ),
        ];

        return (
            <SKinds
                value={
                    tabs.some((tab) => tab.value === current) ? current : false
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
        );
    }
);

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
