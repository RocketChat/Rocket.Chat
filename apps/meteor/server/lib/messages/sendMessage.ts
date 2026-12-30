import { AppEvents, Apps } from '@rocket.chat/apps';
import { ClientSafeError, Message } from '@rocket.chat/core-services';
import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { MatrixLocalSends, Messages } from '@rocket.chat/models';
import { isAbsoluteURL, isRecord } from '@rocket.chat/tools';
import { ObjectId } from 'mongodb';

import { isMatrixEncryptedMessage } from '../../../lib/isMatrixEncryptedMessage';
import { isRelativeURL } from '../../../lib/utils/isRelativeURL';
import { afterSaveMessage } from '../../hooks/messages/afterSaveMessage';
import { settings } from '../../settings';
import { hasPermissionAsync } from '../authorization/hasPermission';
import { SystemLogger } from '../logger/system';
import { FileUpload } from '../media/file-upload';
import { validateCustomMessageFields } from '../messaging/validateCustomMessageFields';
import { notifyOnRoomChangedById } from '../notifyListener';
import { reportInvalidBlocks } from '../uikit/reportInvalidBlocks';
import { requireMatrixEnvelope, requireMatrixThread } from './matrixEnvelope';
import { acknowledgeMatrixMessage, insertMatrixMessage, type MatrixAdmission } from './matrixLocalSend';

export type SendMessageOptions = {
	matrixMembership?: string;
	matrixAudience?: string;
	matrixMediaId?: string;
	matrixDevice?: { id: string; revision: string };
	upsert?: boolean;
	previewUrls?: string[];
	skipNotifications?: boolean;
};

// TODO: most of the types here are wrong, but I don't want to change them now

/**
 * IMPORTANT
 *
 * This validator prevents malicious href values
 * intending to run arbitrary js code in anchor tags.
 * You should use it whenever the value you're checking
 * is going to be rendered in the href attribute of a
 * link.
 */
const validFullURLParam = (value: unknown) => {
	if (typeof value !== 'string' || (!isAbsoluteURL(value) && !value.startsWith(FileUpload.getPath())) || /^javascript:/i.test(value)) {
		throw new Error('Invalid href value provided');
	}

	return true;
};

const validPartialURLParam = (value: unknown) => {
	if (
		typeof value !== 'string' ||
		(!isRelativeURL(value) && !isAbsoluteURL(value) && !value.startsWith(FileUpload.getPath())) ||
		/^javascript:/i.test(value)
	) {
		throw new Error('Invalid href value provided');
	}

	return true;
};

const isString = (value: unknown) => typeof value === 'string';
const isNumber = (value: unknown) => typeof value === 'number';
const isBoolean = (value: unknown) => typeof value === 'boolean';

const validateFieldsWhenPresent = (value: any, validators: Record<string, (fieldValue: unknown) => boolean>) => {
	Object.entries(validators).forEach(([field, isValid]) => {
		if (value[field] != null && !isValid(value[field])) {
			throw new Error(`Invalid value for field ${field}`);
		}
	});
};

const validateAttachmentsFields = (attachmentField: any) => {
	validateFieldsWhenPresent(attachmentField, {
		short: isBoolean,
		title: isString,
		value: (value) => isString(value) || isNumber(value) || isBoolean(value),
	});

	if (!attachmentField.value || !attachmentField.title) {
		throw new Error('Invalid attachment field, title and value is required');
	}
};

const validateAttachmentsActions = (attachmentActions: any) => {
	validateFieldsWhenPresent(attachmentActions, {
		type: isString,
		text: isString,
		url: validFullURLParam,
		image_url: validFullURLParam,
		is_webview: isBoolean,
		webview_height_ratio: isString,
		msg: isString,
		msg_in_chat_window: isBoolean,
	});
};

const validateAttachment = (attachment: { fields?: unknown[]; actions?: unknown[] }) => {
	validateFieldsWhenPresent(attachment, {
		color: isString,
		text: isString,
		ts: (value) => isString(value) || isNumber(value),
		thumb_url: validFullURLParam,
		button_alignment: isString,
		actions: Array.isArray,
		message_link: validFullURLParam,
		collapsed: isBoolean,
		author_name: isString,
		author_link: validFullURLParam,
		author_icon: validFullURLParam,
		title: isString,
		title_link: validFullURLParam,
		title_link_download: isBoolean,
		image_dimensions: isRecord,
		image_url: validFullURLParam,
		image_preview: isString,
		image_type: isString,
		image_size: isNumber,
		audio_url: validFullURLParam,
		audio_type: isString,
		audio_size: isNumber,
		video_url: validFullURLParam,
		video_type: isString,
		video_size: isNumber,
		fields: Array.isArray,
	});

	if (attachment.fields?.length) {
		attachment.fields.map(validateAttachmentsFields);
	}

	if (attachment.actions?.length) {
		attachment.actions.map(validateAttachmentsActions);
	}
};

const validateBodyAttachments = (attachments: any[]) => attachments.map(validateAttachment);

export const validateMessage = async (message: any, room: any, user: any) => {
	validateFieldsWhenPresent(message, {
		_id: isString,
		msg: isString,
		text: isString,
		alias: isString,
		emoji: isString,
		tmid: isString,
		tshow: isBoolean,
		avatar: validPartialURLParam,
		attachments: Array.isArray,
		blocks: Array.isArray,
	});

	if (message.alias || message.avatar) {
		const isLiveChatGuest = !message.avatar && user.token && user.token === room.v?.token;

		if (!isLiveChatGuest && !(await hasPermissionAsync(user._id, 'message-impersonate', room._id))) {
			throw new Error('Not enough permission');
		}
	}

	if (Array.isArray(message.attachments) && message.attachments.length) {
		validateBodyAttachments(message.attachments);
	}

	if (message.customFields) {
		validateCustomMessageFields({
			customFields: message.customFields,
			messageCustomFieldsEnabled: settings.get<boolean>('Message_CustomFields_Enabled'),
			messageCustomFields: settings.get<string>('Message_CustomFields'),
		});
	}
};

export function prepareMessageObject(
	message: Partial<IMessage>,
	rid: IRoom['_id'],
	user: { _id: string; username?: string; name?: string },
): asserts message is IMessage {
	if (!message.ts) {
		message.ts = new Date();
	}

	if (message.tshow !== true) {
		delete message.tshow;
	}

	const { _id, username, name } = user;
	message.u = {
		_id,
		username: username as string, // FIXME: this is wrong but I don't want to change it now
		name,
	};
	message.rid = rid;

	if (typeof message.msg !== 'string') {
		message.msg = '';
	}

	if (message.ts == null) {
		message.ts = new Date();
	}
}

function notifyAppsAfterInsert(message: IMessage) {
	if (isMatrixEncryptedMessage(message) || !Apps.self?.isLoaded()) return;
	const messageEvent = message.t ? AppEvents.IPostSystemMessageSent : AppEvents.IPostMessageSent;
	void Apps.self.triggerEvent(messageEvent, message);
}

function requireLocalMatrixMedia(room: IRoom, inbound: boolean, mediaId?: string) {
	if (mediaId !== undefined && (inbound || !room.federation?.encryption || !/^[a-f0-9]{32}$/.test(mediaId))) {
		throw new ClientSafeError('error-not-allowed', 'Expected local encrypted Matrix media');
	}
}

async function admitMatrixMessage(message: IMessage, room: IRoom, user: IMessage['u'], options: SendMessageOptions, inbound: boolean) {
	if (message.tmid) await requireMatrixThread(message, room, inbound);
	if (!inbound) return insertMatrixMessage(message, room, user, options);
}

async function deliverMatrixMessage(message: IMessage, room: IRoom, user: IUser, options: SendMessageOptions, admission: MatrixAdmission) {
	try {
		await afterSaveMessage(message, room, user, { options });
	} catch (err) {
		SystemLogger.error({ msg: 'A hook failed after saving a Matrix message', err, messageId: message._id });
		// An interrupted hook is not a rejection if this exact send is still recoverable.
		return acknowledgeMatrixMessage(message, admission.proof, options.matrixMediaId);
	}
	if (message.federation?.eventId) await MatrixLocalSends.removeAdmission(message._id, admission.admissionId);
	return message;
}

/**
 * Validates and sends the message object. This function does not verify the Message_MaxAllowedSize settings.
 * Caller of the function should verify the Message_MaxAllowedSize if needed.
 * There might be same use cases which needs to override this setting. Example - sending error logs.
 */
export const sendMessage = async function (user: any, message: any, room: any, options: SendMessageOptions = {}) {
	const { upsert = false, previewUrls } = options;

	if (!user || !message || !room._id) {
		return false;
	}

	const inbound = Boolean(user.federated && message.federation?.eventId);
	requireLocalMatrixMedia(room, inbound, options.matrixMediaId);
	requireMatrixEnvelope(room, message, inbound, previewUrls);
	await validateMessage(message, room, user);
	prepareMessageObject(message, room._id, user);

	if (settings.get('Message_Read_Receipt_Enabled')) {
		message.unread = true;
	}

	const matrix = isMatrixEncryptedMessage(message);
	const apps = Apps.self;
	if (!matrix && apps?.isLoaded()) {
		const prevent = await apps.triggerEvent(AppEvents.IPreMessageSentPrevent, message);

		if (prevent) {
			return;
		}

		const result = await apps.triggerEvent(
			AppEvents.IPreMessageSentModify,
			await apps.triggerEvent(AppEvents.IPreMessageSentExtend, message),
		);

		if (typeof result === 'object') {
			message = Object.assign(message, result);

			// Some app may have inserted malicious/invalid values in the message, let's check it again
			await validateMessage(message, room, user);
		}
	}

	reportInvalidBlocks(message.blocks, { where: 'message', rid: room._id, userId: user._id });

	message = await Message.beforeSave({ message, room, user, previewUrls, parseUrls: matrix ? false : message.parseUrls });

	if (!message) {
		return;
	}

	requireMatrixEnvelope(room, message, inbound, previewUrls);
	const admission = room.federation?.encryption ? await admitMatrixMessage(message, room, user, options, inbound) : undefined;
	if (admission?.edited) return admission.edited;
	if (admission?.replay) return admission.replay;

	if (!admission && message._id && upsert) {
		const { _id } = message;
		delete message._id;
		await Messages.updateOne(
			{
				_id,
				'u._id': message.u._id,
			},
			{ $set: message },
			{ upsert: true },
		);
		message._id = _id;
	} else if (!admission) {
		if (message._id && (await Messages.findOneById(message._id, { projection: { _id: 1 } }))) return;
		// The model sets _updatedAt on this same object only when it already has an ID, and the encrypted room preview needs it.
		if (matrix) message._id ||= new ObjectId().toHexString();
		const { insertedId } = await Messages.insertOne(message);
		message._id = insertedId;
	}

	notifyAppsAfterInsert(message);

	if (admission) {
		message = await deliverMatrixMessage(message, room, user, options, admission);
	} else {
		await afterSaveMessage(message, room, user, { options });
	}

	void notifyOnRoomChangedById(message.rid);

	// oxlint-disable-next-line typescript/no-unsafe-return -- `message` is a legacy any-typed parameter (see the file TODO) and callers rely on that
	return message;
};
