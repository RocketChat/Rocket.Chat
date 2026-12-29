import type { ContainerContract } from '../../../types/Container.contract.js';

export type MessageToolbarWrapperContract = ContainerContract & {
	/** Shows the toolbar. It stays hidden otherwise: the application decides when a message shows its toolbar. */
	visible?: boolean;
};
