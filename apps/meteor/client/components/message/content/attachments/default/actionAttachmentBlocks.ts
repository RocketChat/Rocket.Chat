import type { MessageAttachmentAction } from '@rocket.chat/core-typings';
import type { ActionsBlock, ButtonElement } from '@rocket.chat/ui-kit';

export const ATTACHMENT_ACTIONS_APP_ID = 'attachment-actions-core';

type Action = MessageAttachmentAction['actions'][number];

export const isVisibleAction = ({ type, msg_in_chat_window: msgInChatWindow, url, image_url: image, text }: Action): boolean =>
	type === 'button' && Boolean(image || text) && Boolean(url || msgInChatWindow);

/**
 * The UiKit rendering of an attachment's actions. A button names itself by the position of its attachment in the
 * message and of its action in the attachment, which is all the server needs to find it in the stored message.
 */
export const getActionAttachmentBlocks = (actions: Action[], attachmentIndex: number): ActionsBlock[] => {
	const blockId = String(attachmentIndex);

	const elements = actions.flatMap((action, index): ButtonElement[] =>
		isVisibleAction(action) && action.text
			? [
					{
						type: 'button',
						appId: ATTACHMENT_ACTIONS_APP_ID,
						blockId,
						actionId: String(index),
						text: { type: 'plain_text', text: action.text },
						...(action.url && { url: action.url }),
					},
				]
			: [],
	);

	return elements.length ? [{ type: 'actions', appId: ATTACHMENT_ACTIONS_APP_ID, blockId, elements }] : [];
};
