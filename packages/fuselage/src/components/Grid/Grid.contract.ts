import type { ContainerContract } from '../../types/Container.contract.js';

/** The breakpoints of the grid, each with its own number of columns and gutter width. */
export type GridBreakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export type GridContract = ContainerContract & {
	[Breakpoint in GridBreakpoint]?: boolean;
};
