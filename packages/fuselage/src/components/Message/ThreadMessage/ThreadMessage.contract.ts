import type { ContainerContract } from '../../../types/Container.contract.js';

export type ThreadMessageContainerContract = ContainerContract;

export type ThreadMessageBodyContract = ContainerContract;

export type ThreadMessageOriginContract = ContainerContract & {
	/** Reads as the body does and starts with a capital, for an origin that is a system message. */
	system?: boolean;
};
