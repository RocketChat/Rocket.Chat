import { createContext } from 'react';

import type { GridBreakpoint } from './Grid.contract.js';

/** How the cells of a `CardGrid` are laid out: a fixed gutter, and a minimum height for each row when it has one. */
export type CardGridLayout = {
	minRowHeight?: number;
};

/** Set by `CardGrid` for the `Grid` it renders, which hands it on to its items and clears it for the grids below. */
export const CardGridLayoutContext = createContext<CardGridLayout | null>(null);

export type GridLayout = {
	/** The breakpoints the grid applies whatever the viewport, from its flags. */
	forced: GridBreakpoint[];
	card: CardGridLayout | null;
};

/** What a `Grid` tells the items directly inside it; an item clears it for what it holds. */
export const GridContext = createContext<GridLayout | null>(null);

/** The gutter of the breakpoints up to `sm` is the narrow one. */
export const gutterOf = (breakpoint: string) => (breakpoint === 'xs' || breakpoint === 'sm' ? 'narrow' : 'wide');
