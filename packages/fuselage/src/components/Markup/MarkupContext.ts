import { createContext } from 'react';

import type { MarkupListContract } from './Markup.contract';

/** Tells the items of a list what marks them. */
export const MarkupListKindContext = createContext<MarkupListContract['kind']>('unordered');
