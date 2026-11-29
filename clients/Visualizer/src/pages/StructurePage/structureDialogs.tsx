import type { TLiteralDto, TStructTypeDto } from '@story/protocol';
import { modals } from '../../shell';
import type { StructureModule } from '../../modules/StructureModule/StructureModule';
import { CreateClassDialog } from './CreateClassDialog';
import { CreateLiteralDialog } from './CreateLiteralDialog';
import { CreateTypeDialog } from './CreateTypeDialog';

export const askNewClass = (
    structure: StructureModule
): Promise<TStructTypeDto | null> =>
    modals.ask<TStructTypeDto | null>(
        (answer) => (
            <CreateClassDialog
                structure={structure}
                onClose={() => answer(null)}
                onCreated={answer}
            />
        ),
        null
    );

export const askNewType = (
    structure: StructureModule,
    owner?: string
): Promise<TStructTypeDto | null> =>
    modals.ask<TStructTypeDto | null>(
        (answer) => (
            <CreateTypeDialog
                structure={structure}
                owner={owner}
                onClose={() => answer(null)}
                onCreated={answer}
            />
        ),
        null
    );

export const askNewLiteral = (
    structure: StructureModule,
    owner?: string
): Promise<TLiteralDto | null> =>
    modals.ask<TLiteralDto | null>(
        (answer) => (
            <CreateLiteralDialog
                structure={structure}
                owner={owner}
                onClose={() => answer(null)}
                onCreated={answer}
            />
        ),
        null
    );
