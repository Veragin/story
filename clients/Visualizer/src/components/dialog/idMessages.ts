import { CATALOG_NAME_RE, validateId, type TIdProblem } from '@story/shared';

export type TIdFieldProblem = TIdProblem | 'taken';

export const idProblemMessage = (problem: TIdFieldProblem): string => {
    switch (problem) {
        case 'required':
            return _('Required');
        case 'dash':
            return _('Ids must not contain "-" (it separates the parts of passage ids).');
        case 'format':
            return _('Start with a lower-case letter; then letters, digits and "_" only.');
        case 'taken':
            return _('This id is taken.');
    }
};

export const idError = (id: string): string | null => {
    const problem = validateId(id);
    return problem === null ? null : idProblemMessage(problem);
};

export const catalogNameError = (name: string): string | null => {
    const problem = validateId(name, CATALOG_NAME_RE);
    if (problem === null) return null;
    return problem === 'dash' ? idProblemMessage(problem) : _('A lower-case identifier, e.g. races');
};
