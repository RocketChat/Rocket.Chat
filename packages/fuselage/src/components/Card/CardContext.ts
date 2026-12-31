import { createContext } from 'react';

/** Whether the card around a part lays its content out in a row. */
export const CardContext = createContext<{ horizontal: boolean }>({ horizontal: false });
