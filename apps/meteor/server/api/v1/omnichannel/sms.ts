import { OmnichannelIntegration, ClientSafeError } from '@rocket.chat/core-services';
import type {
	ILivechatVisitor,
	IUpload,
	MessageAttachment,
	ServiceData,
	FileAttachmentProps,
	IOmnichannelRoomInfo,
} from '@rocket.chat/core-typings';
import { OmnichannelSourceType } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { LivechatVisitors, LivechatRooms, LivechatDepartment, Messages, Uploads } from '@rocket.chat/models';
import { registerGuest } from '@rocket.chat/omni-core';
import { Random } from '@rocket.chat/random';
import { ajv, ajvQuery, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';
import { serverFetch as fetch } from '@rocket.chat/server-fetch';
import * as z from 'zod';

import { API } from '../..';
import { getFileExtension } from '../../../../lib/utils/getFileExtension';
import { FileUpload } from '../../../lib/media/file-upload';
import { withGuestHistoryWriteLease } from '../../../lib/omnichannel/guestHistoryWriteLease';
import type { ILivechatMessage } from '../../../lib/omnichannel/localTypes';
import { sendMessage } from '../../../lib/omnichannel/messages';
import { createRoom } from '../../../lib/omnichannel/rooms';
import { settings } from '../../../settings';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { documentedParameters } from '../../lib/documentedParameters';
import { setCustomField } from './lib/customFields';

const logger = new Logger('SMS');

const getUploadFile = async (details: Omit<IUpload, '_id' | '_updatedAt'>, fileUrl: string) => {
	const response = await fetch(fileUrl, {
		ignoreSsrfValidation: false,
		allowList: settings.get<string>('SSRF_Allowlist'),
	});

	const content = Buffer.from(await response.arrayBuffer());

	const contentSize = content.length;

	if (response.status !== 200 || contentSize === 0) {
		throw new ClientSafeError('error-invalid-file-uploaded', 'Invalid file uploaded');
	}

	const fileStore = FileUpload.getStore('Uploads');

	return fileStore.insert({ ...details, size: contentSize }, content);
};

const defineDepartment = async (idOrName?: string) => {
	if (!idOrName || idOrName === '') {
		return;
	}

	const department = await LivechatDepartment.findOneByIdOrName(idOrName, { projection: { _id: 1 } });
	return department?._id;
};

const defineVisitor = async (smsNumber: string, targetDepartment?: string) => {
	const visitor = await LivechatVisitors.findOneVisitorByPhone(smsNumber);
	let data: { token: string; department?: string } = {
		token: visitor?.token || Random.id(),
	};

	if (!visitor) {
		data = Object.assign(data, {
			username: smsNumber.replace(/[^0-9]/g, ''),
			phone: {
				number: smsNumber,
			},
		});
	}

	if (targetDepartment) {
		data.department = targetDepartment;
	}

	const livechatVisitor = await registerGuest(data, {
		shouldConsiderIdleAgent: settings.get<boolean>('Livechat_enabled_when_agent_idle'),
		shouldConsiderOfflineAgent: settings.get<boolean>('Livechat_accept_chats_with_no_agents'),
	});

	if (!livechatVisitor) {
		throw new ClientSafeError('error-invalid-visitor', 'Invalid visitor');
	}

	return livechatVisitor;
};

const normalizeLocationSharing = (payload: ServiceData) => {
	const { extra: { fromLatitude: latitude, fromLongitude: longitude } = {} } = payload;
	if (!latitude || !longitude) {
		return;
	}

	return {
		type: 'Point',
		coordinates: [parseFloat(longitude), parseFloat(latitude)],
	};
};

const livechatSmsIncomingEndpoints = API.v1.post(
	'livechat/sms-incoming/:service',
	{
		summary: 'Livechat SMS Incoming (Twilio)',
		tags: ['Livechat'],
		description: `Receive SMS.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.42.0            | Added      |`,
		examples: {
			params: {
				service: 'twilio',
			},
			body: {
				'Example 1': {
					value: {
						From: '5551123456789',
						To: '5551987654321',
						Body: 'SMS message',
						ToCountry: 'Brazil',
						ToState: 'RS',
						ToCity: 'Porto Alegre',
						ToZip: '',
						FromCountry: 'Brazil',
						FromState: 'RS',
						FromCity: 'Porto Alegre',
						FromZip: '',
					},
				},
			},
			response: {
				200: {
					default: {
						value: '<Response></Response>',
					},
				},
			},
		},
		params: documentedParameters({ service: z.string().describe('Only the server `twilio` is accepted at moment.') }),
		authRequired: false,
		query: ajvQuery.compile<{ department?: string }>({
			type: 'object',
			properties: {
				department: { type: 'string', description: 'Department id or name the chat is routed to, over the default SMS department' },
			},
			additionalProperties: true,
		}),
		body: ajv.compile<Record<string, unknown>>({
			type: 'object',
			description: "The SMS provider's webhook payload",
		}),
		bodyContentType: 'application/x-www-form-urlencoded',
		response: {
			200: ajv.compile<string>({
				type: 'string',
				description: "The SMS provider's webhook reply (TwiML for Twilio)",
			}),
			400: validateBadRequestErrorResponse,
		},
		responseContentType: { 200: 'text/xml' },
	},
	async function action() {
		const { service } = this.urlParams;
		if (!(await OmnichannelIntegration.isConfiguredSmsService(service))) {
			return API.v1.failure('Invalid service');
		}

		const smsDepartment = settings.get<string>('SMS_Default_Omnichannel_Department');
		const SMSService = await OmnichannelIntegration.getSmsService(service);

		if (!(await SMSService.validateRequest(this.request.clone(), this.bodyParams))) {
			return API.v1.failure('Invalid request');
		}

		const sms = SMSService.parse(this.bodyParams);
		const { department } = this.queryParams;
		let targetDepartment = await defineDepartment(department || smsDepartment);
		if (!targetDepartment) {
			targetDepartment = await defineDepartment(smsDepartment);
		}

		const visitor = await defineVisitor(sms.from, targetDepartment);

		const roomInfo: IOmnichannelRoomInfo = {
			sms: {
				from: sms.to,
			},
			source: {
				type: OmnichannelSourceType.SMS,
				alias: service,
				destination: sms.to,
			},
		};

		const { token } = visitor;
		const room = await withGuestHistoryWriteLease(
			token,
			async () =>
				(await LivechatRooms.findOneOpenByVisitorTokenAndDepartmentIdAndSource(token, targetDepartment, OmnichannelSourceType.SMS)) ??
				createRoom({
					visitor,
					roomInfo,
				}),
		);
		const location = normalizeLocationSharing(sms);
		const rid = room?._id;

		let file: ILivechatMessage['file'];
		const attachments: (MessageAttachment | undefined)[] = [];

		const [media] = sms?.media || [];
		if (media) {
			const { url: smsUrl, contentType } = media;
			const details = {
				name: 'Upload File',
				type: contentType,
				rid,
				visitorToken: token,
			};

			let uploadedFile: IUpload | undefined;
			try {
				uploadedFile = await getUploadFile(details, smsUrl);
				// The guest's history may have been removed while the media was downloading.
				if (rid && !(await LivechatRooms.findOneOpenByRoomIdAndVisitorToken(rid, token, { projection: { _id: 1 } }))) {
					throw new Error('error-invalid-room');
				}
				file = {
					_id: uploadedFile._id,
					name: uploadedFile.name || 'file',
					type: uploadedFile.type,
					format: uploadedFile.identify?.format,
					size: uploadedFile.size,
				};
				const fileUrl = FileUpload.getPath(`${file._id}/${encodeURI(file.name || 'file')}`);

				const fileType = file.type as string;

				if (/^image\/.+/.test(fileType)) {
					const attachment: FileAttachmentProps = {
						title: file.name,
						type: 'file',
						description: file.description,
						title_link: fileUrl,
						image_url: fileUrl,
						image_type: fileType,
						image_size: file.size,
					};

					if (file.identify?.size) {
						attachment.image_dimensions = file?.identify.size;
					}

					attachments.push(attachment);
				} else if (/^audio\/.+/.test(fileType)) {
					const attachment: FileAttachmentProps = {
						title: file.name,
						type: 'file',
						description: file.description,
						title_link: fileUrl,
						audio_url: fileUrl,
						audio_type: fileType,
						audio_size: file.size,
						title_link_download: true,
					};

					attachments.push(attachment);
				} else if (/^video\/.+/.test(fileType)) {
					const attachment: FileAttachmentProps = {
						title: file.name,
						type: 'file',
						description: file.description,
						title_link: fileUrl,
						video_url: fileUrl,
						video_type: fileType,
						video_size: file.size as number,
						title_link_download: true,
					};

					attachments.push(attachment);
				} else {
					const attachment = {
						title: file.name,
						type: 'file',
						description: file.description,
						format: getFileExtension(file.name),
						title_link: fileUrl,
						title_link_download: true,
						size: file.size as number,
					};

					attachments.push(attachment);
				}
			} catch (err) {
				logger.error({ msg: 'Attachment upload failed', err });
				if (uploadedFile) {
					file = undefined;
					await Uploads.expireById(uploadedFile._id).catch((error) => {
						logger.error({ msg: 'Failed to expire rejected SMS upload', err: error });
					});
				}
				const attachment = {
					title: 'Attachment upload failed',
					type: 'file',
					description: 'An attachment was received, but upload to server failed',
				};

				attachments.push(attachment);
			}
		}

		const messageToSend: {
			guest: ILivechatVisitor;
			message: ILivechatMessage;
			roomInfo: IOmnichannelRoomInfo;
		} = {
			guest: visitor,
			roomInfo,
			message: {
				_id: Random.id(),
				rid,
				token,
				msg: sms.body,
				...(location && { location }),
				...(attachments && { attachments: attachments.filter((a: any): a is MessageAttachment => !!a) }),
				...(file && { file }),
			},
		};

		const expireUnreferencedUpload = async () => {
			if (!file) {
				return;
			}
			try {
				if (!(await Messages.getMessageByFileId(file._id))) {
					await Uploads.expireById(file._id);
				}
			} catch (err) {
				logger.error({ msg: 'Failed to check or expire SMS upload', err });
			}
		};

		try {
			const sent = await sendMessage(messageToSend);
			if (!sent?._id) {
				await expireUnreferencedUpload();
			}
			const msg = SMSService.response();
			setImmediate(async () => {
				if (sms.extra) {
					if (sms.extra.fromCountry) {
						await setCustomField(messageToSend.message.token, 'country', sms.extra.fromCountry);
					}
					if (sms.extra.fromState) {
						await setCustomField(messageToSend.message.token, 'state', sms.extra.fromState);
					}
					if (sms.extra.fromCity) {
						await setCustomField(messageToSend.message.token, 'city', sms.extra.fromCity);
					}
					if (sms.extra.fromZip) {
						await setCustomField(messageToSend.message.token, 'zip', sms.extra.fromZip);
					}
				}
			});

			return msg;
		} catch (e: any) {
			await expireUnreferencedUpload();
			return SMSService.error(e);
		}
	},
);

type LivechatSmsIncomingEndpoints = ExtractRoutesFromAPI<typeof livechatSmsIncomingEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatSmsIncomingEndpoints {}
}
