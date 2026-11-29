import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import type { EntityFormStore } from './EntityFormStore';

export type TEntityFieldsProps<D> = {
    store: EntityFormStore;
    structure: StructureModule;
    draft: D;
};
