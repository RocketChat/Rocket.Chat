import type { ActionsBlock } from '@rocket.chat/ui-kit';

export const EMAIL_INBOX_APP_ID = 'email-inbox-core';

export const SEND_ATTACHMENT_ACTION_ID = 'send-attachment';

/** The offer to email the files of a message: the button carries the message whose files it sends. */
export const sendAttachmentActions = ({ fileMessageId, text }: { fileMessageId: string; text: string }): ActionsBlock => ({
	type: 'actions',
	appId: EMAIL_INBOX_APP_ID,
	blockId: fileMessageId,
	elements: [
		{
			type: 'button',
			appId: EMAIL_INBOX_APP_ID,
			blockId: fileMessageId,
			actionId: SEND_ATTACHMENT_ACTION_ID,
			text: { type: 'plain_text', text },
			value: fileMessageId,
		},
	],
});
