import { createContext, useContext } from 'react';

import type { ItemDensity } from './types.js';

export type ItemGroupContextValue = {
	registerTitle: (id: string) => () => void;
	registerDisclosure: (id: string) => () => void;
	/**
	 * Whether a row of the group leads with an `ItemDisclosure`, so the others keep its column.
	 */
	disclosures: boolean;
	/**
	 * How deep the group sits: 0 for a top-level group, 1 for a group nested in one of its rows, and so on.
	 */
	depth: number;
	density: ItemDensity;
};

export const ItemGroupContext = createContext<ItemGroupContextValue>({
	registerTitle: () => () => undefined,
	registerDisclosure: () => () => undefined,
	disclosures: false,
	depth: -1,
	density: 'compact',
});

export const useItemGroupContext = () => useContext(ItemGroupContext);
