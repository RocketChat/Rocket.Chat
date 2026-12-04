import { isQuoteAttachment } from '@rocket.chat/core-typings';
import type { IMessage, ISecurityLabel, IUser } from '@rocket.chat/core-typings';
import { Messages } from '@rocket.chat/models';
import { isTruthy } from '@rocket.chat/tools';

import { checkMessageEdit, labelNewMessage } from '../../hooks/messages/labelNewMessage';

type LabelFields = Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'securityAccess'>;

const withoutLabel = <T extends LabelFields>(message: T): Omit<T, keyof LabelFields> => {
	const { securityLabel: _label, securityLabelMeta: _meta, securityAccess: _access, ...rest } = message;
	return rest;
};

const linkedMessageId = (link: string): string | undefined => {
	try {
		return new URL(link).searchParams.get('msg') ?? undefined;
	} catch {
		return undefined;
	}
};

/**
 * The labels of the messages a message quotes or forwards, as its quote attachments name them.
 */
const quotedLabelsOf = async (message: Pick<IMessage, 'attachments'>): Promise<ISecurityLabel[]> => {
	const ids = (message.attachments ?? [])
		.filter(isQuoteAttachment)
		.map(({ message_link: link }) => linkedMessageId(link))
		.filter(isTruthy);
	if (!ids.length) {
		return [];
	}
	const quoted = await Messages.findVisibleByIds<Pick<IMessage, 'securityLabel'>>(ids, { projection: { securityLabel: 1 } }).toArray();
	return quoted.map(({ securityLabel }) => securityLabel).filter(isTruthy);
};

/**
 * Gives a new message the label the server decides for it: whatever label fields the client or an app sent are
 * replaced. A message type does not exempt a message, since clients may set one. Runs once the message's quotes are
 * resolved, since a quote decides the label too.
 */
export const applySecurityLabel = async <T extends IMessage>(message: T, sender: Pick<IUser, '_id' | 'username'>): Promise<T> => ({
	...(withoutLabel(message) as T),
	...(await labelNewMessage(message.securityLabel, message.rid, sender, await quotedLabelsOf(message))),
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

/**
 * Refuses an edit, once its quotes are resolved, that the message's label does not allow.
 */
export const assertSecurityLabelEditAllowed = async (message: IMessage, editor: Pick<IUser, '_id'>): Promise<void> => {
	const quoted = await quotedLabelsOf(message);
	if (!message.securityLabel && !quoted.length) {
		return;
	}
	await checkMessageEdit(message.securityLabel, editor._id, quoted);
};

/**
 * The label fields a message copying another message's content carries, so the copy is as protected as its source.
 */
export const securityLabelFieldsOf = ({ securityLabel, securityLabelMeta, securityAccess }: LabelFields): Partial<LabelFields> =>
	securityLabel ? { securityLabel, ...(securityLabelMeta && { securityLabelMeta }), ...(securityAccess && { securityAccess }) } : {};
