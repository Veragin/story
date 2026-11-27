import type {
    TCatalogEntryDto,
    TDeleteReferencesDto,
    TEntityDto,
    TEntityKind,
    TStructTypeDto,
} from '@story/protocol';
import { modals, router } from '../../shell';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import type { EntitiesModule } from '../../modules/EntitiesModule/EntitiesModule';
import { CreateCatalogEntryDialog } from './CreateCatalogEntryDialog';
import { CreateEntityDialog } from './CreateEntityDialog';
import { DeletePreviewDialog } from './DeletePreviewDialog';

type TConfirmDelete = {
    title: string;
    message: string;
    preview: () => Promise<TDeleteReferencesDto>;
};

export const confirmDelete = (options: TConfirmDelete): Promise<boolean> =>
    modals.ask<boolean>(
        (answer) => (
            <DeletePreviewDialog
                {...options}
                onDelete={() => answer(true)}
                onClose={() => answer(false)}
            />
        ),
        false
    );

export const openCreateEntity = async (
    kind: TEntityKind,
    entities: EntitiesModule,
    structure: StructureModule
) => {
    const entity = await modals.ask<TEntityDto | null>(
        (answer) => (
            <CreateEntityDialog
                kind={kind}
                entities={entities}
                structure={structure}
                onClose={() => answer(null)}
                onCreated={answer}
            />
        ),
        null
    );
    if (entity) router.navigate({ page: 'entities', kind, id: entity.id });
};

export const openCreateCatalogEntry = async (
    type: TStructTypeDto,
    catalog: string,
    entities: EntitiesModule,
    structure: StructureModule
) => {
    const entry = await modals.ask<TCatalogEntryDto | null>(
        (answer) => (
            <CreateCatalogEntryDialog
                type={type}
                catalog={catalog}
                entities={entities}
                structure={structure}
                onClose={() => answer(null)}
                onCreated={answer}
            />
        ),
        null
    );
    if (entry) router.navigate({ page: 'catalog', catalog, id: entry.id });
};
