import { MediaCall } from '@rocket.chat/core-services';
import type { IMediaCall } from '@rocket.chat/core-typings';
import type { CallAnswer, CallFeature, ServerMediaCallSignal } from '@rocket.chat/media-signaling';
import { callFeatureList, callAnswerList } from '@rocket.chat/media-signaling';
import { MediaCalls } from '@rocket.chat/models';
import {
	ajv,
	validateNotFoundErrorResponse,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';
import type { JSONSchemaType } from 'ajv';

import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

type MediaCallsAnswer = {
	callId: string;
	contractId: string;

	answer: CallAnswer;

	supportedFeatures?: CallFeature[];
};

const MediaCallsAnswerSchema: JSONSchemaType<MediaCallsAnswer> = {
	type: 'object',
	properties: {
		callId: {
			type: 'string',
		},
		contractId: {
			type: 'string',
		},
		answer: {
			type: 'string',
			enum: callAnswerList,
		},
		supportedFeatures: {
			type: 'array',
			items: {
				type: 'string',
				enum: callFeatureList,
			},
			nullable: true,
		},
	},
	required: ['callId', 'contractId', 'answer'],
	additionalProperties: false,
};

export const isMediaCallsAnswerProps = ajv.compile<MediaCallsAnswer>(MediaCallsAnswerSchema);

const mediaCallsAnswerEndpoints = API.v1.post(
	'media-calls.answer',
	{
		summary: 'Answer a Media Call',
		tags: ['Media Calls'],
		response: {
			200: ajv.compile<{
				call: IMediaCall;
			}>({
				additionalProperties: false,
				type: 'object',
				properties: {
					call: {
						type: 'object',
						$ref: '#/components/schemas/IMediaCall',
						description: 'The updated call information.',
					},
					success: {
						type: 'boolean',
						description: 'Indicates if the request was successful.',
					},
				},
				required: ['call', 'success'],
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
		body: isMediaCallsAnswerProps,
		authRequired: true,
	},
	async function action() {
		const call = await MediaCall.answerCall(this.userId, this.bodyParams);

		return API.v1.success({
			call,
		});
	},
);

type MediaCallsAnswerEndpoints = ExtractRoutesFromAPI<typeof mediaCallsAnswerEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends MediaCallsAnswerEndpoints {}
}

type MediaCallsStateSignalsParams = {
	contractId: string;
};

const MediaCallsStateSignalsSchema: JSONSchemaType<MediaCallsStateSignalsParams> = {
	type: 'object',
	properties: {
		contractId: {
			type: 'string',
		},
	},
	required: ['contractId'],
	additionalProperties: false,
};

export const isMediaCallsStateSignalsProps = ajv.compile<MediaCallsStateSignalsParams>(MediaCallsStateSignalsSchema);

const mediaCallsStateEndpoints = API.v1
	.get(
		'media-calls.state',
		{
			summary: 'Get Current Media Call State',
			tags: ['Media Calls'],
			description: `Returns ongoing media calls the authenticated user is part of. It shows call's latest server-side state — \`ringing\`, \`active\`, etc.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.4.0   | Added       |`,
			examples: {
				response: {
					200: {
						ringing: {
							summary: 'Outbound call is still ringing',
							value: {
								calls: [
									{
										_id: '9f44ec94-2046-4fac-976b-fa8b0e022b08',
										service: 'webrtc',
										kind: 'direct',
										state: 'ringing',
										createdBy: {
											type: 'user',
											id: 'aEGCdnFoBFCFNdiyX',
											contractId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4',
										},
										createdAt: '2026-04-30T13:30:53.165Z',
										caller: {
											type: 'user',
											id: 'aEGCdnFoBFCFNdiyX',
											contractId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4',
											displayName: 'Funke Olasupo',
											username: 'funke.olasupo',
										},
										callee: {
											type: 'user',
											id: 'iaZWAXecuCuBx4FnX',
											displayName: 'Agent1',
											username: 'agent1',
										},
										expiresAt: '2026-04-30T13:33:02.878Z',
										uids: ['aEGCdnFoBFCFNdiyX', 'iaZWAXecuCuBx4FnX'],
										ended: false,
										callerRequestedId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4-38b61a15-8c41-4ee4-be75-977c48cd94ea',
										features: ['audio', 'screen-share', 'transfer', 'hold'],
										_updatedAt: '2026-04-30T13:31:02.878Z',
									},
								],
								success: true,
							},
						},
						active: {
							summary: 'Call has been picked up and is active',
							value: {
								calls: [
									{
										_id: '9f44ec94-2046-4fac-976b-fa8b0e022b08',
										service: 'webrtc',
										kind: 'direct',
										state: 'active',
										createdBy: {
											type: 'user',
											id: 'aEGCdnFoBFCFNdiyX',
											contractId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4',
										},
										createdAt: '2026-04-30T13:30:53.165Z',
										caller: {
											type: 'user',
											id: 'aEGCdnFoBFCFNdiyX',
											contractId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4',
											displayName: 'Funke Olasupo',
											username: 'funke.olasupo',
										},
										callee: {
											type: 'user',
											id: 'iaZWAXecuCuBx4FnX',
											contractId: '7488b84e-e096-46fb-8d62-1e6e3db479c9',
											displayName: 'Agent1',
											username: 'agent1',
										},
										expiresAt: '2026-04-30T13:33:12.993Z',
										uids: ['aEGCdnFoBFCFNdiyX', 'iaZWAXecuCuBx4FnX'],
										ended: false,
										callerRequestedId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4-38b61a15-8c41-4ee4-be75-977c48cd94ea',
										features: ['audio', 'screen-share', 'transfer', 'hold'],
										_updatedAt: '2026-04-30T13:31:12.993Z',
										acceptedAt: '2026-04-30T13:31:10.070Z',
										activatedAt: '2026-04-30T13:31:12.698Z',
									},
								],
								success: true,
							},
						},
						empty: {
							summary: 'User has no in-flight calls',
							value: {
								calls: [],
								success: true,
							},
						},
					},
				},
			},
			response: {
				200: ajv.compile<{
					calls: IMediaCall[];
				}>({
					additionalProperties: false,
					type: 'object',
					properties: {
						calls: {
							type: 'array',
							items: {
								type: 'object',
								$ref: '#/components/schemas/IMediaCall',
							},
							description: 'The list of active calls.',
						},
						success: {
							type: 'boolean',
							description: 'Indicates the request was successful.',
						},
					},
					required: ['calls', 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
			authRequired: true,
		},
		async function action() {
			const calls = await MediaCalls.findAllNotOverByUid(this.userId).toArray();

			return API.v1.success({
				calls,
			});
		},
	)
	.get(
		'media-calls.stateSignals',
		{
			summary: 'Get Media Call State Signals',
			tags: ['Media Calls'],
			parameterDescriptions: {
				contractId: 'Identifier of the calling client session (contract) the state signals are built for.',
			},
			response: {
				200: ajv.compile<{
					signals: ServerMediaCallSignal[];
				}>({
					additionalProperties: false,
					type: 'object',
					properties: {
						signals: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									type: { type: 'string' },
									callId: { type: 'string' },
								},
								required: ['callId', 'type'],
								additionalProperties: true,
							},
							description: 'The list of signals that were already sent for the active calls.',
						},
						success: {
							type: 'boolean',
							description: 'Indicates the request was successful.',
						},
					},
					required: ['signals', 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
			query: isMediaCallsStateSignalsProps,
			authRequired: true,
		},
		async function action() {
			const { contractId } = this.queryParams;
			const signals = await MediaCall.getUserStateSignals(this.userId, contractId);

			return API.v1.success({
				signals,
			});
		},
	);

type MediaCallsStateEndpoints = ExtractRoutesFromAPI<typeof mediaCallsStateEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends MediaCallsStateEndpoints {}
}

type MediaCallsInfoParams = {
	callId: string;
};

const MediaCallsInfoSchema: JSONSchemaType<MediaCallsInfoParams> = {
	type: 'object',
	properties: {
		callId: {
			type: 'string',
		},
	},
	required: ['callId'],
	additionalProperties: false,
};

export const isMediaCallsInfoProps = ajv.compile<MediaCallsInfoParams>(MediaCallsInfoSchema);

const mediaCallsInfoEndpoints = API.v1.get(
	'media-calls.info',
	{
		summary: 'Get Media Call Details',
		tags: ['Media Calls'],
		description: `Returns the stored record for a media call, including ended calls. The record includes the sipCallId for external (SIP) calls. Only participants of the call can access the record.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			query: {
				callId: '9f44ec94-2046-4fac-976b-fa8b0e022b08',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							call: {
								_id: '9f44ec94-2046-4fac-976b-fa8b0e022b08',
								service: 'webrtc',
								kind: 'direct',
								state: 'hangup',
								createdBy: {
									type: 'user',
									id: 'aEGCdnFoBFCFNdiyX',
									contractId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4',
								},
								createdAt: '2026-09-23T13:30:53.165Z',
								caller: {
									type: 'user',
									id: 'aEGCdnFoBFCFNdiyX',
									contractId: '7b96e74d-1e01-412a-8bcb-145db1bc9ac4',
									displayName: 'Dana Reyes',
									username: 'dana.reyes',
								},
								callee: {
									type: 'sip',
									id: '+15550100123',
									displayName: 'Acme Support',
								},
								ended: true,
								endedBy: {
									type: 'user',
									id: 'aEGCdnFoBFCFNdiyX',
								},
								endedAt: '2026-09-23T13:35:10.402Z',
								expiresAt: '2026-09-23T13:36:10.402Z',
								acceptedAt: '2026-09-23T13:31:02.118Z',
								activatedAt: '2026-09-23T13:31:03.540Z',
								uids: ['aEGCdnFoBFCFNdiyX'],
								features: ['audio'],
								sipCallId: '3c4f8a1e-92b7-4d6e@sip.example.com',
								_updatedAt: '2026-09-23T13:35:10.402Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							error: "must have required property 'callId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				404: {
					'Not Found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			callId: 'The media call ID.',
		},
		response: {
			200: ajv.compile<{
				call: IMediaCall;
			}>({
				additionalProperties: false,
				type: 'object',
				properties: {
					call: {
						type: 'object',
						$ref: '#/components/schemas/IMediaCall',
					},
					success: {
						type: 'boolean',
						description: 'Indicates the request was successful.',
					},
				},
				required: ['call', 'success'],
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			404: validateNotFoundErrorResponse,
		},
		query: isMediaCallsInfoProps,
		authRequired: true,
	},
	async function action() {
		const call = await MediaCalls.findOneById(this.queryParams.callId);

		if (!call?.uids.includes(this.userId)) {
			return API.v1.notFound();
		}

		return API.v1.success({
			call,
		});
	},
);

type MediaCallsInfoEndpoints = ExtractRoutesFromAPI<typeof mediaCallsInfoEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends MediaCallsInfoEndpoints {}
}
