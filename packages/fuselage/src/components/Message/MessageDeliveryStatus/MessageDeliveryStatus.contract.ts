import type { ReactNode } from 'react';

import type { ActionContract } from '../../../types/Attributes.contract';

export type MessageDeliveryStatusContract = ActionContract & {
	/** Where a message of the user's own stands: being sent, waiting for the connection, failed and about to be tried again, or failed. */
	variant: 'sending' | 'queued' | 'retrying' | 'failed';
	/** What happened, in words. */
	children?: ReactNode;
	/** The actions on the message, as `MessageDeliveryStatusAction`s, on a line under the status. */
	actions?: ReactNode;
};

export type MessageDeliveryStatusActionContract = ActionContract & {
	children?: ReactNode;
	/** `danger` for an action that discards the message. */
	variant?: 'default' | 'danger';
};
