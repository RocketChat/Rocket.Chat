import { createContext, useContext } from 'react';

import type { ItemDensity } from './types';

export type ItemGroupContextValue = {
	/**
	 * Gives the first title that asks the id the group already points to. Any other title gets nothing and keeps its own.
	 */
	claimTitleId: (claimant: string) => string | undefined;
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
	claimTitleId: () => undefined,
	registerTitle: () => () => undefined,
	registerDisclosure: () => () => undefined,
	disclosures: false,
	depth: -1,
	density: 'compact',
});

export const useItemGroupContext = () => useContext(ItemGroupContext);
