import type { ContainerContract } from '../../types/Container.contract.js';

export type TileContract = ContainerContract & {
	/** How far the tile is raised above the page; the `nb` elevations and `0` raise it by nothing. */
	elevation?: '0' | '1' | '2' | '1nb' | '2nb';
	/** Drops the default padding, for a surface whose content brings its own. */
	flush?: boolean;
};
