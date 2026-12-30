import { Message, Omnichannel, ClientSafeError } from '@rocket.chat/core-services';
import {
	type IUser,
	type IMessage,
	type MessageAttachment,
	type MessageTypesValues,
	type IOmnichannelSystemMessage,
	type ILivechatVisitor,
	type IOmnichannelRoom,
	isFileAttachment,
	isFileImageAttachment,
	type AtLeast,
} from '@rocket.chat/core-typings';
import colors from '@rocket.chat/fuselage-tokens/dist/colors.json';
import { Logger } from '@rocket.chat/logger';
import { MessageTypes } from '@rocket.chat/message-types';
import { LivechatRooms, Messages, Uploads, Users } from '@rocket.chat/models';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

import { settings } from '../../settings';
import { callbacks } from '../callbacks';
import { i18n } from '../i18n';
import { FileUpload } from '../media/file-upload';
import * as Mailer from '../notifications/email/api';
import { getTimezone } from '../utils/lib/getTimezone';

const logger = new Logger('Livechat-SendTranscript');

const DOMPurify = createDOMPurify(new JSDOM('').window);

async function buildAttachmentsHTML(
	attachments: MessageAttachment[],
	files: IMessage['files'],
	roomId: IOmnichannelRoom['_id'],
	InvalidFileMessage: string,
	escapeHtml: (str: string) => string,
): Promise<string> {
	let filesHTML = '';

	for (const attachment of attachments) {
		if (!isFileAttachment(attachment)) {
			continue;
		}

		if (!isFileImageAttachment(attachment)) {
			filesHTML += `<div>${escapeHtml(attachment.title || '')}${InvalidFileMessage}</div>`;
			continue;
		}

		const file = files?.find((file) => file.name === attachment.title);

		if (!file) {
			filesHTML += `<div>${escapeHtml(attachment.title || '')}${InvalidFileMessage}</div>`;
			continue;
		}

		const uploadedFile = typeof file._id === 'string' ? await Uploads.findOneByIdAndRoomId(file._id, roomId) : null;

		if (!uploadedFile) {
			filesHTML += `<div>${escapeHtml(file.name)}${InvalidFileMessage}</div>`;
			continue;
		}

		const uploadedFileBuffer = await FileUpload.getBuffer(uploadedFile);
		filesHTML += `<div style="color: ${colors.n700}; margin-top: 4px; flex-direction: column;">
					<p>${escapeHtml(file.name)}</p>
					<img src="data:${attachment.image_type};base64,${uploadedFileBuffer.toString('base64')}" style="width: 400px; max-height: 240px; object-fit: contain; object-position: 0;" />
				</div>`;
	}

	return filesHTML;
}

export async function sendTranscript({
	token,
	rid,
	email,
	subject,
	user,
}: {
	token: string;
	rid: string;
	email: string;
	subject?: string;
	user?: Pick<IUser, '_id' | 'name' | 'username' | 'utcOffset'> | null;
}): Promise<boolean> {
	logger.debug({ msg: 'Sending conversation transcript', rid, token });

	const room = await LivechatRooms.findOneById<Pick<IOmnichannelRoom, '_id' | 'v'>>(rid, { projection: { _id: 1, v: 1 } });
	if (!room) {
		throw new Error('error-invalid-room');
	}

	const visitor = room?.v as ILivechatVisitor;
	if (token !== visitor?.token) {
		throw new Error('error-invalid-visitor');
	}

	const userLanguage = settings.get<string>('Language') || 'en';
	const timezone = getTimezone(user);
	logger.debug({ msg: 'Transcript will be sent using timezone', timezone });

	const showAgentInfo = settings.get<boolean>('Livechat_show_agent_info');
	const showSystemMessages = settings.get<boolean>('Livechat_transcript_show_system_messages');
	const closingMessage = await Messages.findLivechatClosingMessage(rid, { projection: { ts: 1 } });
	const ignoredMessageTypes: MessageTypesValues[] = [
		'livechat_navigation_history',
		'livechat_transcript_history',
		'command',
		'livechat-close',
		'livechat-started',
		'livechat_video_call',
		'omnichannel_priority_change_history',
	];
	const messages = Messages.findVisibleByRoomIdNotContainingTypesBeforeTs(
		rid,
		ignoredMessageTypes,
		closingMessage?.ts ? new Date(closingMessage.ts) : new Date(),
		showSystemMessages,
		{
			sort: { ts: 1 },
		},
	);
	let html = '<div> <hr>';
	const InvalidFileMessage = `<div style="background-color: ${colors.n100}; text-align: center; border-color: ${
		colors.n250
	}; border-width: 1px; border-style: solid; border-radius: 4px; padding-top: 8px; padding-bottom: 8px; margin-top: 4px;">${i18n.t(
		'This_attachment_is_not_supported',
		{ lng: userLanguage },
	)}</div>`;

	function escapeHtml(str: string): string {
		if (typeof str !== 'string') return '';
		return str
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#x27;')
			.replace(/\//g, '&#x2F;');
	}

	const dateFormatter = new Intl.DateTimeFormat(userLanguage, {
		timeZone: timezone,
		calendar: 'gregory',
		year: 'numeric',
		month: 'long',
		day: 'numeric',
	});
	const timeFormatter = new Intl.DateTimeFormat(userLanguage, { timeZone: timezone, hour: 'numeric', minute: '2-digit' });

	for await (const message of messages) {
		let author;
		if (message.u._id === visitor._id) {
			author = i18n.t('You', { lng: userLanguage });
		} else {
			author = showAgentInfo ? message.u.name || message.u.username : i18n.t('Agent', { lng: userLanguage });
		}

		const messageType = MessageTypes.getType(message);

		let messageContent = messageType?.system
			? DOMPurify.sanitize(`
				<i>${messageType.text(i18n.cloneInstance({ interpolation: { escapeValue: false } }).t, message)}}</i>`)
			: escapeHtml(message.msg);

		let filesHTML = '';

		if (message.attachments && message.attachments?.length > 0) {
			messageContent = escapeHtml(message.attachments[0].description || '');

			filesHTML = await buildAttachmentsHTML(message.attachments, message.files, room._id, InvalidFileMessage, escapeHtml);
		}

		// Some mail clients can't render the narrow no-break space Intl puts before AM/PM
		const datetime = `${dateFormatter.format(new Date(message.ts))} ${timeFormatter.format(new Date(message.ts))}`.replace(/\u202f/g, ' ');
		const singleMessage = `
			<p><strong>${escapeHtml(author)}</strong>  <em>${escapeHtml(datetime)}</em></p>
			<p>${messageContent}</p>
			<p>${filesHTML}</p>
		`;
		html += singleMessage;
	}

	html = `${html}</div>`;

	const fromEmail = settings.get<string>('From_Email').match(/\b[A-Z0-9._%+-]+@(?:[A-Z0-9-]+\.)+[A-Z]{2,4}\b/i);
	const emailFromRegexp = fromEmail ? fromEmail[0] : settings.get<string>('From_Email');

	// Some endpoints allow the caller to pass a different `subject` via parameter.
	// IF subject is passed, we'll use that one and treat it as an override
	// IF no subject is passed, we fallback to the setting `Livechat_transcript_email_subject`
	// IF that is not configured, we fallback to 'Transcript of your livechat conversation', which is the default value
	// As subject and setting value are user input, we don't translate them
	const mailSubject =
		subject ||
		settings.get<string>('Livechat_transcript_email_subject') ||
		i18n.t('Transcript_of_your_livechat_conversation', { lng: userLanguage });

	await Mailer.send({
		to: email,
		from: emailFromRegexp,
		replyTo: emailFromRegexp,
		subject: mailSubject,
		html,
	});

	setImmediate(() => {
		void callbacks.run('livechat.sendTranscript', messages, email);
	});

	const requestData: IOmnichannelSystemMessage['requestData'] = {
		type: 'user',
		visitor,
		user,
	};

	if (!user?.username) {
		const cat = await Users.findOneById('rocket.cat', { projection: { _id: 1, username: 1, name: 1 } });
		if (cat) {
			requestData.user = cat;
			requestData.type = 'visitor';
		}
	}

	if (!requestData.user) {
		logger.error('rocket.cat user not found');
		throw new Error('No user provided and rocket.cat not found');
	}

	await Message.saveSystemMessage<IOmnichannelSystemMessage>('livechat_transcript_history', room._id, '', requestData.user, {
		requestData,
	});

	return true;
}

export async function requestTranscript({
	rid,
	email,
	subject,
	user,
}: {
	rid: string;
	email: string;
	subject: string;
	user: AtLeast<IUser, '_id' | 'username' | 'utcOffset' | 'name'>;
}) {
	// `v` is required by the MAC-limit check below
	const room = await LivechatRooms.findOneById(rid, { projection: { _id: 1, open: 1, transcriptRequest: 1, v: 1 } });

	if (!room?.open) {
		throw new ClientSafeError('error-invalid-room', 'Invalid room');
	}

	if (room.transcriptRequest) {
		throw new ClientSafeError('error-transcript-already-requested', 'Transcript already requested');
	}

	if (!(await Omnichannel.isWithinMACLimit(room))) {
		throw new Error('error-mac-limit-reached');
	}

	const { _id, username, name, utcOffset } = user;
	const transcriptRequest = {
		requestedAt: new Date(),
		requestedBy: {
			_id,
			username,
			name,
			utcOffset,
		},
		email,
		subject,
	};

	await LivechatRooms.setEmailTranscriptRequestedByRoomId(rid, transcriptRequest);
	return true;
}
