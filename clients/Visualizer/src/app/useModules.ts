import { createSafeContext } from '@story/ui';
import type { TModules } from './modules';

export const [ModulesContext, useModules] = createSafeContext<TModules>('ModulesContext');

export type { TModules } from './modules';
