import { createContext } from 'react';

import type { MarkupListContract } from './Markup.contract.js';

/** Tells the items of a list what marks them. */
export const MarkupListKindContext = createContext<MarkupListContract['kind']>('unordered');

/** Tells the cells of a table whether they are in its header row. */
export const MarkupTableHeaderContext = createContext(false);
