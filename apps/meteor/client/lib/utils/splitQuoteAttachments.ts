import type { IMessage, MessageAttachment } from '@rocket.chat/core-typings';
import { isQuoteAttachment } from '@rocket.chat/core-typings';

/**
 * `attachmentIndexes` tells where each of the returned attachments is in the stored message. An encrypted message
 * has none: its attachments are the decrypted ones, whose positions the stored message does not share.
 */
export const splitQuoteAttachments = (attachments: MessageAttachment[] = [], message?: Pick<IMessage, 't'>) => ({
	quotes: attachments.filter(isQuoteAttachment),
	attachments: attachments.filter((attachment) => !isQuoteAttachment(attachment)),
	attachmentIndexes:
		message?.t === 'e2e' ? undefined : attachments.flatMap((attachment, index) => (isQuoteAttachment(attachment) ? [] : [index])),
});
