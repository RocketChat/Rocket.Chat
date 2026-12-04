import type { IMessage, IUser } from '@rocket.chat/core-typings';

import { labelNewMessage } from '../../hooks/messages/labelNewMessage';

type LabelFields = Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'securityAccess'>;

const withoutLabel = <T extends LabelFields>(message: T): Omit<T, keyof LabelFields> => {
	const { securityLabel: _label, securityLabelMeta: _meta, securityAccess: _access, ...rest } = message;
	return rest;
};

/**
 * Gives a new message the label the server decides for it: whatever label fields the client or an app sent are
 * replaced. A message type does not exempt a message, since clients may set one.
 */
export const applySecurityLabel = async <T extends IMessage>(message: T, sender: Pick<IUser, '_id' | 'username'>): Promise<T> => ({
	...(withoutLabel(message) as T),
	...(await labelNewMessage(message.securityLabel, message.rid, sender)),
});

/**
 * Keeps an edited message under the label it was sent with: a label is permanent once sent.
 */
export const keepSecurityLabelOf = <T extends IMessage>(message: T, original: LabelFields): T => {
	const { securityLabel, securityLabelMeta, securityAccess } = original;
	return {
		...(withoutLabel(message) as T),
		...(securityLabel && { securityLabel }),
		...(securityLabelMeta && { securityLabelMeta }),
		...(securityAccess && { securityAccess }),
	};
};
