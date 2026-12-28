import { createContext, useContext } from 'react';

export type ItemContextValue = {
	descriptionIds: string[];
	registerDescription: (id: string) => () => void;
	registerTitle: (id: string) => () => void;
	/** What the row's parts restyle themselves from, where a rule on the row can no longer reach them. */
	highlighted: boolean;
	/** Whether the row sits on the selected surface, which a part's own color has to stay legible on. */
	selected: boolean;
	grabbable: boolean;
	dragging: boolean;
	/** Whether the gap between the row's slots is the wide one, which hidden actions pull in. */
	wide: boolean;
	/**
	 * What an `ItemContent` the row could not see tells it: whether it holds more than one line, until the returned function
	 * withdraws it. The row is wide while any of them holds more. Absent when the row knows.
	 */
	reportLines?: (lines: boolean) => (() => void) | undefined;
};

export const ItemContext = createContext<ItemContextValue>({
	descriptionIds: [],
	registerDescription: () => () => undefined,
	registerTitle: () => () => undefined,
	highlighted: false,
	selected: false,
	grabbable: false,
	dragging: false,
	wide: false,
});

export const useItemContext = () => useContext(ItemContext);

/**
 * Where the actions of a row sit: on one of its lines, and whether the lines must keep their height, or `detached`, away
 * from the row's own slots. Without one they are a slot of the row or of a group header. Hidden actions pull in the gap
 * in front of them only as a slot or on a line, and only on a line do they overhang it.
 */
export const ItemRowContext = createContext<{ fixedHeight: boolean } | 'detached' | null>(null);

/**
 * Keeps the actions of a row shown while a menu inside them is open and the focus has left the row, until the returned
 * function releases them. Each open menu holds them on its own. Only a row's hidden actions provide it.
 */
export const ItemActionsContext = createContext<(() => () => void) | undefined>(undefined);

/** What a group title that is a button tells its header, which then reacts to the pointer as a row with a target does. */
export const ItemGroupHeaderContext = createContext<(() => () => void) | undefined>(undefined);
