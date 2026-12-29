import type { ReactNode } from 'react';

import type { ActionContract } from '../../../types/Attributes.contract';

export type MessageDeliveryStatusContract = ActionContract & {
	/** Where a message of the user's own stands: being sent, waiting for the connection, failed and about to be tried again, or failed. */
	variant: 'sending' | 'queued' | 'retrying' | 'failed';
	/** What happened, in words. */
	children?: ReactNode;
	/** Controls that act on the message, such as retrying or deleting it. */
	actions?: ReactNode;
};
