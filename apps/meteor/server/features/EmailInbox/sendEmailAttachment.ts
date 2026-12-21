import type { IOmnichannelRoom, IUpload } from '@rocket.chat/core-typings';
import { LivechatRooms, Messages, Rooms, Uploads } from '@rocket.chat/models';
import { isTruthy } from '@rocket.chat/tools';
import type Mail from 'nodemailer/lib/mailer';

import { i18n } from '../../lib/i18n';
import { FileUpload } from '../../lib/media/file-upload';
import { sendMessage } from '../../lib/messages/sendMessage';
import { notifyOnMessageChange } from '../../lib/notifyListener';
import { settings } from '../../settings';
import { inboxes } from './EmailInbox';
import { getRocketCatUser, sendEmail, sendErrorReplyMessage } from './sendEmail';

const language = settings.get<string>('Language') || 'en';
const t = i18n.getFixedT(language);

async function buildMailAttachment(file: IUpload): Promise<Mail.Attachment | undefined> {
	const buffer = await FileUpload.getBuffer(file);
	if (!buffer) {
		return;
	}
	return {
		content: buffer,
		contentType: file.type,
		filename: file.name,
	};
}

const sendSuccessReplyMessage = async (options: { room: IOmnichannelRoom; msgId: string; sender: string }): Promise<unknown> => {
	if (!options?.room?._id || !options?.msgId) {
		return;
	}
	const message = {
		groupable: false,
		msg: `@${options.sender} Attachment was sent successfully`,
		_id: String(Date.now()),
		rid: options.room._id,
		ts: new Date(),
	};

	const user = await getRocketCatUser();
	if (!user) {
		return;
	}

	return sendMessage(user, message, options.room);
};

/**
 * Emails the files of a message to the customer of its room; resolves to whether they were handed to the inbox.
 * Only a message of the given room, while it is open, and only for whoever sent the files or serves that room.
 * The note and the confirmation wait for the inbox to take the email, so a failed send leaves everything as it was.
 */
export async function sendEmailAttachment(messageId: string, { rid, userId }: { rid: string; userId: string }): Promise<boolean> {
	const message = await Messages.findOneById(messageId);
	if (!message || message.rid !== rid) {
		return false;
	}

	const fileRefs = (message.files || [message.file]).filter(isTruthy);
	if (!fileRefs.length) {
		return false;
	}

	const room = await Rooms.findOneById<IOmnichannelRoom>(message.rid);
	if (!room?.email || !room.open || (message.u._id !== userId && room.servedBy?._id !== userId)) {
		return false;
	}

	const inbox = inboxes.get(room.email.inbox);

	if (!inbox) {
		await sendErrorReplyMessage(`Email inbox ${room.email.inbox} not found or disabled.`, {
			msgId: message._id,
			sender: message.u.username,
			rid: room._id,
		});
		return false;
	}

	const files = await Uploads.findByIds(fileRefs.map((f) => f._id)).toArray();
	const emailAttachments = await Promise.all(files.map(buildMailAttachment));
	const validAttachments = emailAttachments.filter((a): a is Mail.Attachment => Boolean(a));
	if (validAttachments.length === 0) {
		return false;
	}

	const emailText =
		message?.attachments
			?.map((a) => a.description)
			.filter(Boolean)
			.join('\n\n') || '';

	const info = await sendEmail(
		inbox,
		{
			to: room.email?.replyTo,
			subject: room.email?.subject,
			text: emailText,
			attachments: validAttachments,
			inReplyTo: Array.isArray(room.email?.thread) ? room.email?.thread[0] : room.email?.thread,
			references: ([] as string[]).concat(room.email?.thread || []),
		},
		{
			msgId: message._id,
			sender: message.u.username,
			rid: message.rid,
		},
	);

	if (!info) {
		return false;
	}

	await LivechatRooms.updateEmailThreadByRoomId(room._id, info.messageId);

	await Messages.setBlocksById(message._id, [
		{
			type: 'context',
			elements: [
				{
					type: 'mrkdwn',
					text: `**${t('To')}:** ${room.email.replyTo}\n**${t('Subject')}:** ${room.email.subject}`,
				},
			],
		},
	]);
	void notifyOnMessageChange({ id: message._id });

	await sendSuccessReplyMessage({
		msgId: message._id,
		sender: message.u.username,
		room,
	});

	return true;
}
