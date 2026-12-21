import type { IUiKitCoreApp, UiKitCoreAppBlockActionPayload } from '@rocket.chat/core-services';
import { isActionAttachment } from '@rocket.chat/core-typings';
import type { IMessage, IUser, MessageAttachment } from '@rocket.chat/core-typings';
import { Messages, Rooms, Users } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import type * as UiKit from '@rocket.chat/ui-kit';

import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { slashCommands } from '../../lib/utils/slashCommand';
import { executeSendMessage } from '../../meteor-methods/messages/sendMessage';
import { settings } from '../../settings';

export const ATTACHMENT_ACTIONS_APP_ID = 'attachment-actions-core';

const asId = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

const asIndex = (value: unknown): number | undefined =>
	typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value) ? Number(value) : undefined;

const slashCommandPattern = /^\/([^\s]+)(.*)/s;

const isTrustedAuthor = async (author: IMessage['u']): Promise<boolean> => {
	if (author._id === 'rocket.cat') {
		return true;
	}

	const poster = await Users.findOneById(author._id, { projection: { type: 1, roles: 1 } });

	return Boolean(
		poster && (poster.type === 'bot' || poster.type === 'app' || poster.roles?.some((role) => role === 'bot' || role === 'app')),
	);
};

const asText = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

/** The action at the position when the clients show it as a button that is for the chat window, whatever else it holds. */
const clickableAction = (attachment: MessageAttachment | undefined, actionIndex: number): Record<string, unknown> | undefined => {
	const action: unknown =
		attachment && isActionAttachment(attachment) && Array.isArray(attachment.actions) ? attachment.actions[actionIndex] : undefined;

	if (typeof action !== 'object' || action === null) {
		return undefined;
	}

	const { type, text: label, image_url: image, url, msg_in_chat_window: inChatWindow } = action as Record<string, unknown>;

	return type === 'button' && (asText(label) || asText(image)) && !url && inChatWindow ? (action as Record<string, unknown>) : undefined;
};

/** Does what a button of a message attachment (the deprecated `attachments[].actions`) says, as the stored message says it. */
export class AttachmentActionsModule implements IUiKitCoreApp {
	appId = ATTACHMENT_ACTIONS_APP_ID;

	async blockAction({
		actionId,
		triggerId,
		payload: { blockId },
		message: mid,
		user,
		room: rid,
		tmid: interactionTmid,
	}: UiKitCoreAppBlockActionPayload): Promise<UiKit.ServerInteraction | undefined> {
		const messageId = asId(mid);
		const roomId = asId(rid);
		const attachmentIndex = asIndex(blockId);
		const actionIndex = asIndex(actionId);

		if (!user || !messageId || !roomId || attachmentIndex === undefined || actionIndex === undefined) {
			return undefined;
		}

		const source = await Messages.findOneById(messageId, { projection: { rid: 1, t: 1, u: 1, content: 1, attachments: 1 } });

		if (source?.rid !== roomId || !(await canAccessRoomIdAsync(roomId, user._id))) {
			return undefined;
		}

		// The client positions the buttons among the decrypted attachments, which are not the stored ones.
		if (source.t === 'e2e' || source.content) {
			return undefined;
		}

		const tmid = asId(interactionTmid);

		if (tmid && (await Messages.findOneById(tmid, { projection: { rid: 1 } }))?.rid !== roomId) {
			return undefined;
		}

		const action = clickableAction(source.attachments?.[attachmentIndex], actionIndex);

		if (!action) {
			return undefined;
		}

		const { msg, msgId, msg_processing_type: processingType = 'sendMessage' } = action;
		const text = asText(msg);

		const answerTo = { triggerId, appId: this.appId, rid: roomId, ...(tmid && { tmid }) };

		switch (processingType) {
			case 'respondWithMessage':
				return text ? { type: 'composer.insert', ...answerTo, text, mode: 'replace' } : undefined;

			case 'respondWithQuotedMessage': {
				const quoted = asId(msgId);
				return quoted ? { type: 'composer.quote', ...answerTo, mid: quoted } : undefined;
			}

			case 'sendMessage':
				return text ? this.sendText({ text, answerTo, user, room: roomId, tmid, author: source.u }) : undefined;

			default:
				return undefined;
		}
	}

	/**
	 * Only what a bot, an app or an integration posted is for the server to act on: the buttons of anyone else
	 * only fill the composer, so a user cannot make another user's click send or run something unseen.
	 */
	private async sendText({
		text,
		answerTo,
		user,
		room,
		tmid,
		author,
	}: {
		text: string;
		answerTo: { triggerId: string; appId: string; rid: string; tmid?: string };
		user: IUser;
		room: string;
		tmid: string | undefined;
		author: IMessage['u'];
	}): Promise<UiKit.ServerInteraction | undefined> {
		const fillComposer = (): UiKit.ServerInteraction => ({ type: 'composer.insert', ...answerTo, text, mode: 'replace' });

		if (!(await isTrustedAuthor(author)) || (await Rooms.findOneById(room, { projection: { encrypted: 1 } }))?.encrypted) {
			return fillComposer();
		}

		const command = slashCommandPattern.exec(text);
		const name = command?.[1].toLowerCase();

		if (command && name && slashCommands.commands[name]) {
			await slashCommands.run({
				command: name,
				params: command[2].trim(),
				message: { _id: Random.id(), rid: room, msg: text, ...(tmid && { tmid }) },
				triggerId: answerTo.triggerId,
				userId: user._id,
			});
			return undefined;
		}

		if (command && !settings.get('Message_AllowUnrecognizedSlashCommand')) {
			return fillComposer();
		}

		await executeSendMessage(user, { rid: room, msg: text, ...(tmid && { tmid }) });
		return undefined;
	}
}
