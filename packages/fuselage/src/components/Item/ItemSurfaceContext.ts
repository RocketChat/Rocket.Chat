import { createContext, useContext } from 'react';

/** The surface a component built on `Item` draws its row as. Read by the row only: a row hands its content `none`. */
export type ItemSurface = 'none' | 'toast';

export const ItemSurfaceContext = createContext<ItemSurface>('none');

export const useItemSurface = () => useContext(ItemSurfaceContext);
