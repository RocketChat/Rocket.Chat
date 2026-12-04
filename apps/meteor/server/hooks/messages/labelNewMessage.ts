import type { IUser, SecurityLabelledFields } from '@rocket.chat/core-typings';
import { makeFunction } from '@rocket.chat/patch-injection';

/**
 * Decides the security label of a new message from the one its sender chose, if any. Messages stay unlabelled on CE.
 */
export const labelNewMessage = makeFunction(
	async (_label: unknown, _rid: string, _sender: Pick<IUser, '_id' | 'username'>): Promise<Partial<SecurityLabelledFields>> => ({}),
);
