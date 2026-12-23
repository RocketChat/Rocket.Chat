import type { AtLeast, IMessage, IRoom, ISubscription, IUser, INotificationItemEmail } from '@rocket.chat/core-typings';
import { escapeHTML } from '@rocket.chat/tools';

import type { RoomIdentification } from '../../../../definition/IRoomTypeConfig';
import { isMatrixEncryptedMessage } from '../../../../lib/isMatrixEncryptedMessage';
import { ltrim } from '../../../../lib/utils/stringUtils';
import { settings } from '../../../settings';
import { callbacks } from '../../callbacks';
import { i18n } from '../../i18n';
import { metrics } from '../../metrics';
import { roomCoordinator } from '../../rooms/roomCoordinator';
import { getURL } from '../../utils/getURL';
import * as Mailer from '../email/api';

type EmailMessage = AtLeast<IMessage, '_id' | 'u' | 'msg' | 't' | 'attachments'>;

let advice = '';
let goToMessage = '';
settings.watch('email_style', () => {
	goToMessage = Mailer.inlinecss('<p><a class=\'btn\' href="[room_path]">{Offline_Link_Message}</a></p>');
});
Mailer.getTemplate('Email_Footer_Direct_Reply', (value) => {
	advice = value;
});

export async function getEmailContent({ message, user, room }: { message: EmailMessage; user?: Pick<IUser, 'language'>; room: IRoom }) {
	const lng = user?.language || settings.get<string>('Language') || 'en';

	const roomName = escapeHTML(`#${await roomCoordinator.getRoomName(room.t, room)}`);
	const userName = escapeHTML(settings.get('UI_Use_Real_Name') ? message.u.name || message.u.username : message.u.username);

	const roomDirectives = roomCoordinator.getRoomDirectives(room.t);

	const files = (message.files || [message.file]).filter((file): file is NonNullable<typeof file> => !!file && file.typeGroup !== 'thumb');
	const hasFiles = files.length > 0;
	const hasText = typeof message.msg === 'string' && message.msg.trim() !== '';
	const isGroupChat = roomDirectives.isGroupChat(room);

	let header;
	if (hasFiles && !hasText) {
		// file-only message
		const isMultipleFiles = files.length > 1;
		let headerKey;
		if (isGroupChat) {
			headerKey = isMultipleFiles ? 'User_uploaded_files_on_channel' : 'User_uploaded_a_file_on_channel';
		} else {
			headerKey = isMultipleFiles ? 'User_uploaded_files_to_you' : 'User_uploaded_a_file_to_you';
		}
		header = i18n.t(headerKey, { username: userName, channel: roomName, count: files.length, lng });
	} else {
		// text message (with or without files)
		header = i18n.t(!isGroupChat ? 'User_sent_a_message_to_you' : 'User_sent_a_message_on_channel', {
			username: userName,
			channel: roomName,
			lng,
		});
	}

	if (message.t === 'e2e') {
		return settings.get('Email_notification_show_message') ? i18n.t('Encrypted_message_preview_unavailable', { lng }) : header;
	}

	if (!settings.get('Email_notification_show_message')) {
		return header;
	}

	const contentParts = [];

	if (hasText) {
		let messageContent = escapeHTML(message.msg);
		message = await callbacks.run('renderMessage', message);
		if (message.tokens && message.tokens.length > 0) {
			message.tokens.forEach((token) => {
				token.text = token.text.replace(/([^$])(\$[^$])/gm, '$1$$$2');
				messageContent = messageContent.replace(token.token, token.text);
			});
		}
		contentParts.push(messageContent.replace(/\n/gm, '<br/>'));
	}

	if (hasFiles) {
		const attachments = message.attachments || [];
		const fileParts = files.map((file, index) => {
			let part = escapeHTML(file.name);
			if (attachments[index]?.description) {
				part += `<br/><br/>${escapeHTML(attachments[index].description)}`;
			}
			return part;
		});
		contentParts.push(fileParts.join('<br/><br/>'));
	}

	if (contentParts.length > 0) {
		return `${header}:<br/><br/>${contentParts.join('<br/><br/>')}`;
	}

	if (Array.isArray(message.attachments) && message.attachments.length > 0) {
		const [attachment] = message.attachments;

		let content = '';

		if (attachment.title) {
			content += `${escapeHTML(attachment.title)}<br/>`;
		}
		if (attachment.text) {
			content += `${escapeHTML(attachment.text)}<br/>`;
		}

		return `${header}:<br/><br/>${content}`;
	}

	return header;
}

const getButtonUrl = (room: IRoom, subscription: RoomIdentification, message: Pick<IMessage, '_id'>) => {
	const basePath = roomCoordinator.getRouteLink(room.t, subscription);

	const path = `${ltrim(basePath, '/')}?msg=${message._id}`;
	return getURL(
		path,
		{
			full: true,
			cloud: settings.get('Offline_Message_Use_DeepLink'),
			cloud_route: 'room',
			cloud_params: {
				rid: room._id,
				mid: message._id,
			},
		},
		settings.get('DeepLink_Url'),
	);
};

function generateNameEmail(name: string | undefined, email: string) {
	return `${String(name).replace(/@/g, '%40').replace(/[<>,]/g, '')} <${email}>`;
}

export async function getEmailData({
	message,
	receiver,
	sender,
	subscription,
	room,
	emailAddress,
	hasMentionToUser,
}: {
	message: EmailMessage;
	receiver: Pick<IUser, 'language' | 'name' | 'username'>;
	sender: Pick<IUser, '_id' | 'emails'>;
	subscription: RoomIdentification;
	room: IRoom;
	emailAddress: string;
	hasMentionToUser: boolean;
}) {
	const username = settings.get('UI_Use_Real_Name') ? message.u.name || message.u.username : message.u.username;
	let subjectKey = 'Offline_Mention_All_Email';

	if (!roomCoordinator.getRoomDirectives(room.t).isGroupChat(room)) {
		subjectKey = 'Offline_DM_Email';
	} else if (hasMentionToUser) {
		subjectKey = 'Offline_Mention_Email';
	}

	const emailSubject = Mailer.replace(settings.get<string>(subjectKey), {
		user: username,
		room: await roomCoordinator.getRoomName(room.t, room),
	});
	const content = await getEmailContent({
		message,
		user: receiver,
		room,
	});

	const room_path = getButtonUrl(room, subscription, message);

	const receiverName = settings.get('UI_Use_Real_Name') ? receiver.name || receiver.username : receiver.username;
	const allowReply = !room.federation?.encryption && !isMatrixEncryptedMessage(message);
	const directReply = allowReply && settings.get<boolean>('Direct_Reply_Enable');

	const email: INotificationItemEmail['data'] & { headers: Record<string, string> } = {
		from: generateNameEmail(username, settings.get<string>('From_Email')),
		to: generateNameEmail(receiverName, emailAddress),
		subject: emailSubject,
		html: content + goToMessage + (directReply ? advice : ''),
		data: {
			room_path,
		},
		headers: {},
	};

	if (allowReply && sender.emails?.length && settings.get('Add_Sender_To_ReplyTo')) {
		const [senderEmail] = sender.emails;
		email.headers['Reply-To'] = generateNameEmail(username, senderEmail.address);
	}

	// If direct reply enabled, email content with headers
	if (directReply) {
		const replyto = settings.get<string>('Direct_Reply_ReplyTo') || settings.get<string>('Direct_Reply_Username');

		const separator = settings.get<string>('Direct_Reply_Separator');
		// Reply-To header with format "username+messageId@domain"
		email.headers['Reply-To'] =
			`${replyto.split('@')[0].split(separator)[0]}${separator}${message.tmid || message._id}@${replyto.split('@')[1]}`;
	}

	return email;
}

export function sendEmailFromData(data: INotificationItemEmail['data']) {
	return Mailer.send(data).then(() => {
		metrics.notificationsSent.inc({ notification_type: 'email' });
		metrics.notificationsSentTotal.inc({ notification_type: 'email' });
	});
}

export function shouldNotifyEmail({
	disableAllMessageNotifications,
	statusConnection,
	emailNotifications,
	isHighlighted,
	hasMentionToUser,
	hasMentionToAll,
	hasReplyToThread,
	roomType,
	isThread,
}: {
	disableAllMessageNotifications: boolean;
	statusConnection?: string;
	emailNotifications: ISubscription['emailNotifications'];
	isHighlighted: boolean;
	hasMentionToUser: boolean;
	hasMentionToAll: boolean;
	hasReplyToThread: boolean;
	roomType: IRoom['t'];
	isThread: boolean;
}) {
	// email notifications are disabled globally
	if (!settings.get('Accounts_AllowEmailNotifications')) {
		return false;
	}

	// user/room preference to nothing
	if (emailNotifications === 'nothing') {
		return false;
	}

	// user connected (don't need to send him an email)
	if (statusConnection === 'online') {
		return false;
	}

	// no user or room preference
	if (emailNotifications == null) {
		if (disableAllMessageNotifications && !isHighlighted && !hasMentionToUser && !hasReplyToThread) {
			return false;
		}

		// default server preference is disabled
		if (settings.get('Accounts_Default_User_Preferences_emailNotificationMode') === 'nothing') {
			return false;
		}
	}

	return (
		(roomType === 'd' ||
			isHighlighted ||
			emailNotifications === 'all' ||
			hasMentionToUser ||
			(!disableAllMessageNotifications && hasMentionToAll)) &&
		(isHighlighted || !isThread || hasReplyToThread)
	);
}
