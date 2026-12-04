import type { IMessage } from '@rocket.chat/core-typings';

/**
 * The message as the room keeps it for previews. Every member gets the same room document, so a labelled message
 * is kept without its content: the preview says a labelled message was sent, by whom and when.
 */
export const roomLastMessage = <T extends IMessage | null | undefined>(message: T): T => {
	if (!message?.securityLabel) {
		return message;
	}
	const { _id, rid, ts, u, _updatedAt, tmid, tshow, securityLabel, securityAccess, securityLabelMeta } = message;
	const kept = { _id, rid, ts, u, _updatedAt, tmid, tshow, securityLabel, securityAccess, securityLabelMeta, msg: '' };
	return Object.fromEntries(Object.entries(kept).filter(([, value]) => value !== undefined)) as unknown as T;
};
