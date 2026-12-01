import { Omnichannel } from '@rocket.chat/core-services';
import type { IOmnichannelRoom } from '@rocket.chat/core-typings';
import { LivechatRooms, Users } from '@rocket.chat/models';
import {
	ajv,
	isPOSTLivechatTranscriptParams,
	isPOSTLivechatTranscriptRequestParams,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { i18n } from '../../../lib/i18n';
import { sendTranscript, requestTranscript } from '../../../lib/omnichannel/sendTranscript';
import type { ExtractRoutesFromAPI } from '../../ApiClass';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const livechatTranscriptEndpoints = API.v1
	.post(
		'livechat/transcript',
		{
			body: isPOSTLivechatTranscriptParams,
			response: {
				200: ajv.compile<{ message: string }>({
					type: 'object',
					properties: {
						message: { type: 'string' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['message', 'success'],
					additionalProperties: false,
				}),
				400: ajv.compile<{ success: false; message?: string; error?: string; errorType?: string; stack?: string }>({
					type: 'object',
					properties: {
						success: { type: 'boolean', enum: [false] },
						message: { type: 'string' },
						error: { type: 'string' },
						errorType: { type: 'string' },
						stack: { type: 'string' },
					},
					required: ['success'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { token, rid, email } = this.bodyParams;
			if (!(await sendTranscript({ token, rid, email }))) {
				return API.v1.failure({ message: i18n.t('Error_sending_livechat_transcript') });
			}

			return API.v1.success({ message: i18n.t('Livechat_transcript_sent') });
		},
	)
	.delete(
		'livechat/transcript/:rid',
		{
			authRequired: true,
			permissionsRequired: ['send-omnichannel-chat-transcript'],
			response: {
				200: successResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.urlParams;
			const room = await LivechatRooms.findOneById<Pick<IOmnichannelRoom, 'open' | 'transcriptRequest' | 'v'>>(rid, {
				projection: { open: 1, transcriptRequest: 1, v: 1 },
			});

			if (!room?.open) {
				throw new Error('error-invalid-room');
			}
			if (!room.transcriptRequest) {
				throw new Error('error-transcript-not-requested');
			}

			if (!(await Omnichannel.isWithinMACLimit(room))) {
				throw new Error('error-mac-limit-reached');
			}

			await LivechatRooms.unsetEmailTranscriptRequestedByRoomId(rid);

			return API.v1.success();
		},
	)
	.post(
		'livechat/transcript/:rid',
		{
			authRequired: true,
			permissionsRequired: ['send-omnichannel-chat-transcript'],
			body: isPOSTLivechatTranscriptRequestParams,
			response: {
				200: successResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { rid } = this.urlParams;
			const { email, subject } = this.bodyParams;

			const user = await Users.findOneById(this.userId, {
				projection: { _id: 1, username: 1, name: 1, utcOffset: 1 },
			});

			if (!user) {
				throw new Error('error-invalid-user');
			}

			await requestTranscript({ rid, email, subject, user });

			return API.v1.success();
		},
	);

type LivechatTranscriptEndpoints = ExtractRoutesFromAPI<typeof livechatTranscriptEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatTranscriptEndpoints {}
}
