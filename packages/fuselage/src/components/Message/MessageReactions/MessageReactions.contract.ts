import type { AriaAttributes, ReactNode } from 'react';

import type { ActionContract } from '../../../types/Attributes.contract.js';
import type { ContainerContract } from '../../../types/Container.contract.js';

/** The reactions under a message, laid out as a toolbar of pills. */
export type MessageReactionsContract = ContainerContract & Pick<AriaAttributes, 'aria-orientation'>;

export type MessageReactionContract = ActionContract & {
	/** Marks a reaction the user is among, in a stronger color. */
	mine?: boolean;
	children?: ReactNode;
};

/**
 * The action that adds a reaction. It shows while the message is hovered or holds the keyboard focus; on React Native a
 * long press on the message reveals it.
 */
export type MessageReactionActionContract = ActionContract;
