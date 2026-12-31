import type { AtLeast, IMessage, IRoom, ISubscription, IUser, INotificationItemEmail } from '@rocket.chat/core-typings';
import { escapeHTML } from '@rocket.chat/tools';

import type { RoomIdentification } from '../../../../definition/IRoomTypeConfig';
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

const headerKeys = {
	text: {
		channel: { root: 'User_sent_a_message_on_channel', thread: 'User_sent_a_message_in_thread_on_channel' },
		direct: { root: 'User_sent_a_message_to_you', thread: 'User_sent_a_message_in_thread_to_you' },
	},
	file: {
		channel: { root: 'User_uploaded_a_file_on_channel', thread: 'User_uploaded_a_file_in_thread_on_channel' },
		direct: { root: 'User_uploaded_a_file_to_you', thread: 'User_uploaded_a_file_in_thread_to_you' },
	},
	files: {
		channel: { root: 'User_uploaded_files_on_channel', thread: 'User_uploaded_files_in_thread_on_channel' },
		direct: { root: 'User_uploaded_files_to_you', thread: 'User_uploaded_files_in_thread_to_you' },
	},
} as const;

function getHeaderKey({
	isFileOnly,
	isMultipleFiles,
	isGroupChat,
	isThread,
}: {
	isFileOnly: boolean;
	isMultipleFiles: boolean;
	isGroupChat: boolean;
	isThread: boolean;
}) {
	let content: keyof typeof headerKeys = 'text';
	if (isFileOnly) {
		content = isMultipleFiles ? 'files' : 'file';
	}
	return headerKeys[content][isGroupChat ? 'channel' : 'direct'][isThread ? 'thread' : 'root'];
}

export async function getEmailContent({ message, user, room }: { message: EmailMessage; user?: Pick<IUser, 'language'>; room: IRoom }) {
	const lng = user?.language || settings.get<string>('Language') || 'en';

	const roomName = escapeHTML(`#${await roomCoordinator.getRoomName(room.t, room)}`);
	const userName = escapeHTML(settings.get('UI_Use_Real_Name') ? message.u.name || message.u.username : message.u.username);

	const roomDirectives = roomCoordinator.getRoomDirectives(room.t);

	const files = (message.files || [message.file]).filter((file): file is NonNullable<typeof file> => !!file && file.typeGroup !== 'thumb');
	const hasFiles = files.length > 0;
	const hasText = typeof message.msg === 'string' && message.msg.trim() !== '';
	const isGroupChat = roomDirectives.isGroupChat(room);

	const isThread = Boolean(message.tmid);

	const headerKey = getHeaderKey({ isFileOnly: hasFiles && !hasText, isMultipleFiles: files.length > 1, isGroupChat, isThread });
	const header = i18n.t(headerKey, { username: userName, channel: roomName, count: files.length, lng });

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

const subjectKeys = {
	direct: { root: 'Offline_DM_Email', thread: 'Offline_DM_Thread_Email' },
	mention: { root: 'Offline_Mention_Email', thread: 'Offline_Mention_Thread_Email' },
	message: { root: 'Offline_Mention_All_Email', thread: 'Offline_Thread_Email' },
} as const;

function getSubjectKey({ isGroupChat, isMentioned, isThread }: { isGroupChat: boolean; isMentioned: boolean; isThread: boolean }) {
	let reason: keyof typeof subjectKeys = 'message';
	if (!isGroupChat) {
		reason = 'direct';
	} else if (isMentioned) {
		reason = 'mention';
	}
	return subjectKeys[reason][isThread ? 'thread' : 'root'];
}

export async function getEmailData({
	message,
	receiver,
	sender,
	subscription,
	room,
	emailAddress,
	isMentioned,
}: {
	message: EmailMessage;
	receiver: Pick<IUser, 'language' | 'name' | 'username'>;
	sender: Pick<IUser, '_id' | 'emails'>;
	subscription: RoomIdentification;
	room: IRoom;
	emailAddress: string;
	isMentioned: boolean;
}) {
	const username = settings.get('UI_Use_Real_Name') ? message.u.name || message.u.username : message.u.username;
	const subjectKey = getSubjectKey({
		isGroupChat: roomCoordinator.getRoomDirectives(room.t).isGroupChat(room),
		isMentioned,
		isThread: Boolean(message.tmid),
	});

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

	const email: INotificationItemEmail['data'] & { headers: Record<string, string> } = {
		from: generateNameEmail(username, settings.get<string>('From_Email')),
		to: generateNameEmail(receiverName, emailAddress),
		subject: emailSubject,
		html: content + goToMessage + (settings.get<boolean>('Direct_Reply_Enable') ? advice : ''),
		data: {
			room_path,
		},
		headers: {},
	};

	if (sender.emails?.length && settings.get('Add_Sender_To_ReplyTo')) {
		const [senderEmail] = sender.emails;
		email.headers['Reply-To'] = generateNameEmail(username, senderEmail.address);
	}

	// If direct reply enabled, email content with headers
	if (settings.get<boolean>('Direct_Reply_Enable')) {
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
