import type { ContainerContract } from '../../types/Container.contract.js';

export type CardContract = ContainerContract & {
	/** Lays its content out in a row, which wraps on a narrow viewport, instead of a column. */
	horizontal?: boolean;
	/** The roomier padding of a card that leads a page. */
	hero?: boolean;
	/** Shows the pointer and the hover surface, for a card that acts when pressed. */
	clickable?: boolean;
};

export type CardBodyContract = ContainerContract & {
	flexDirection?: 'row' | 'column';
	/** The full height of what holds it. */
	height?: 'full';
};

export type CardTitleContract = ContainerContract & {
	/** A hint shown in a tooltip next to the title. */
	info?: string;
	/** The heading level, which also sets its size. */
	variant?: 'h3' | 'h4' | 'h5';
};
