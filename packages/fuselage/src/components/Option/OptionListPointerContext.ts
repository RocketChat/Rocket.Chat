import { createContext } from 'react';

/**
 * Whether the pointer is over the list of options an option is in: while it is, the pointer marks the row it is on, and
 * the row the keyboard holds stops looking focused unless it is selected.
 */
export const OptionListPointerContext = createContext(false);
