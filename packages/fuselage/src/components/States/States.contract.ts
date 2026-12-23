import type { IconContract } from '../../primitives/Icon/Icon.contract';
import type { DisplayContract } from '../../types/Display.contract';

/** An empty or error state, and each part of it but the icon: what happened, and what the user can do next. */
export type StatesPartContract = DisplayContract;

/** The glyph of a state, on a round surface. */
export type StatesIconContract = IconContract & {
	/** Colors the glyph by the kind of state; a `color` wins over it. */
	variation?: 'danger' | 'success' | 'warning' | 'primary';
};
