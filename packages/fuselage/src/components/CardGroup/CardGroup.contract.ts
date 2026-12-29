import type { ContainerContract } from '../../types/Container.contract.js';

export type CardGroupContract = ContainerContract & {
	/** Where the cards sit along the line. */
	align?: 'start' | 'center' | 'end';
	/** Grows the cards to fill the group. */
	stretch?: boolean;
	/** Lets the cards wrap onto more lines. */
	wrap?: boolean;
	/** Stacks the cards in a column. */
	vertical?: boolean;
};
