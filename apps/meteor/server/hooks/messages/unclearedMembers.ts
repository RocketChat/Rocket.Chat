import type { IMessage } from '@rocket.chat/core-typings';
import { Subscriptions } from '@rocket.chat/models';
import { makeFunction } from '@rocket.chat/patch-injection';

/**
 * The room members, other than the sender, who may not read a message. Every member but the sender for a labelled
 * message, since CE can evaluate no clearance; no one for an unlabelled one.
 */
export const getUnclearedMemberIds = makeFunction(async (message: Pick<IMessage, 'rid' | 'u' | 'securityLabel'>): Promise<string[]> => {
	if (!message.securityLabel) {
		return [];
	}
	return (await Subscriptions.findByRoomIdAndNotUserId(message.rid, message.u._id, { projection: { 'u._id': 1 } }).toArray()).map(
		({ u }) => u._id,
	);
});
