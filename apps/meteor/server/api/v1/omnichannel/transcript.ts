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
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../..';
import { i18n } from '../../../lib/i18n';
import { sendTranscript, requestTranscript } from '../../../lib/omnichannel/sendTranscript';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { documentedParameters } from '../../lib/documentedParameters';

const livechatTranscriptEndpoints = API.v1
	.post(
		'livechat/transcript',
		{
			summary: 'Request Omnichannel Transcript',
			tags: ['Omnichannel Transcript'],
			description: `The endpoint is used by visitors to request a transcript of their chat to be sent to their email once the conversation ends. The room must be closed before you can send a transcript.

You can also request transcripts for older conversations given that you know the older token and room ID.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.70.0             | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							rid: 'XFzMqgn33DcsQkpJp',
							token: 'iNKE8a6k6cjbqWhWd',
							email: 'visitor@rocket.chat',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								message: 'Livechat transcript sent',
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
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
			summary: 'Delete Omnichannel Transcript',
			tags: ['Omnichannel Transcript'],
			description: `This endpoint is used to cancel any transcript requests for an open room, meaning that the chat transcript won't be sent after the chat is closed. You can not use Send Omnichannel Transcript endpoint twice at a time. You must delete the previous request with this endpoint before requesting again.
Permission required: \`send-omnichannel-chat-transcript\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0            | Added       |`,
			params: documentedParameters({ rid: z.string().describe('The room ID.') }),
			authRequired: true,
			permissionsRequired: ['send-omnichannel-chat-transcript'],
			response: {
				200: validateSuccessResponse,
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
			summary: 'Send Omnichannel Transcript',
			tags: ['Omnichannel Transcript'],
			description: `This endpoint is used by agents and managers to schedule an email transcript to be sent once the chat is closed.
Permission required: \`send-omnichannel-chat-transcript\`
The room must be opened.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0            | Added       |`,
			examples: {
				body: {
					'Example 1': {
						value: {
							email: 'email@test.com',
							subject: 'Livechat Transcript',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'email' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'subject' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			params: documentedParameters({ rid: z.string().describe('The room ID.') }),
			authRequired: true,
			permissionsRequired: ['send-omnichannel-chat-transcript'],
			body: isPOSTLivechatTranscriptRequestParams,
			response: {
				200: validateSuccessResponse,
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
