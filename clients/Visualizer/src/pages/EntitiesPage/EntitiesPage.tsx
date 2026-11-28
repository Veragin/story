import { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import type { TEntityKind } from '@story/protocol';
import { useModules } from '../../app/useModules';
import { MasterDetailPage } from '../../components/layout/MasterDetailPage';
import { PageContainer, router, usePageStore } from '../../shell';
import { CatalogEntryForm } from './CatalogEntryForm';
import { CatalogFormStore } from './CatalogFormStore';
import { CatalogList } from './CatalogList';
import { EntityFormStore } from './EntityFormStore';
import { EntityForm } from './EntityForm';
import { EntityList } from './EntityList';
import { EntityTabs } from './EntityTabs';
import { entityKindLabel } from './entityFields';

type TProps = {
    kind?: TEntityKind;
    catalog?: string;
    id?: string;
};

export const EntitiesPage = observer(({ kind, catalog, id }: TProps) => {
    const { structure, entities, events } = useModules();
    useEffect(() => structure.start(), [structure]);
    const s = usePageStore(() => new EntityFormStore({ entities, events }));
    const c = usePageStore(() => new CatalogFormStore({ entities, events }));

    useEffect(() => {
        void s.refreshSelected();
        void c.refreshSelected();
    }, [s, c]);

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

    const catalogType = structure.types.find(
        (type) => type.catalog?.name === catalog
    );

    return (
        <PageContainer>
            <MasterDetailPage
                header={
                    <EntityTabs
                        kind={kind ?? s.kind}
                        catalog={catalog}
                        entityStore={s}
                        catalogStore={c}
                        structure={structure}
                    />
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
                            title={entityKindLabel(s.kind)}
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
