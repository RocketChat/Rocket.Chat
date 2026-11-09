import type { ContainerContract } from '../../types/Container.contract.js';

export type PopoverSurfaceContract = ContainerContract & {
	/** Caps the height at a share of the viewport; the content scrolls past it. */
	maxHeight?: 'half-screen' | 'most-of-screen';
	/** Drops the block padding, for content that reaches the surface's edges. */
	flush?: boolean;
	/** How far the surface is raised above the page. */
	elevation?: '1' | '2';
};
