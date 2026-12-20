import { hashLoginToken } from '@rocket.chat/account-utils';
import { Push, ClientSafeError } from '@rocket.chat/core-services';
import { pushTokenTypes } from '@rocket.chat/core-typings';
import type { IMessage, IPushNotificationConfig, IPushToken, IPushTokenTypes, PushTokenTarget } from '@rocket.chat/core-typings';
import { Messages, PushToken, Users, Rooms, Settings } from '@rocket.chat/models';
import {
	ajv,
	isPushGetProps,
	validateNotFoundErrorResponse,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';
import type { JSONSchemaType } from 'ajv';

import { canAccessRoomAsync } from '../../lib/authorization/canAccessRoom';
import PushNotification from '../../lib/notifications/push-config/lib/PushNotification';
import { executePushTest } from '../../lib/pushConfig';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import type { SuccessResult } from '../definition';

type PushTokenPOST = {
	id?: string;
	type: IPushTokenTypes;
	value: string;
	appName: string;
	voipToken?: string;
};

const PushTokenPOSTSchema: JSONSchemaType<PushTokenPOST> = {
	type: 'object',
	properties: {
		id: {
			type: 'string',
			nullable: true,
		},
		type: {
			type: 'string',
			enum: pushTokenTypes,
		},
		value: {
			type: 'string',
			minLength: 1,
		},
		appName: {
			type: 'string',
			minLength: 1,
		},
		voipToken: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['type', 'value', 'appName'],
	additionalProperties: false,
};

export const isPushTokenPOSTProps = ajv.compile<PushTokenPOST>(PushTokenPOSTSchema);

type PushTokenDELETE = {
	token: string;
};

const PushTokenDELETESchema: JSONSchemaType<PushTokenDELETE> = {
	type: 'object',
	properties: {
		token: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['token'],
	additionalProperties: false,
};

export const isPushTokenDELETEProps = ajv.compile<PushTokenDELETE>(PushTokenDELETESchema);

type PushTokenResult = Pick<IPushToken, '_id' | 'tokenType' | 'tokenValue' | 'appName' | 'userId' | 'enabled' | 'createdAt' | '_updatedAt'>;

/**
 * Pick only the attributes we actually want to return on the endpoint, ensuring nothing from older schemas get mixed in
 */
function cleanTokenResult(result: Omit<IPushToken, 'authToken'>): PushTokenResult {
	const { _id, tokenType, tokenValue, appName, userId, enabled, createdAt, _updatedAt } = result;

	return {
		_id,
		tokenType,
		tokenValue,
		appName,
		userId,
		enabled,
		createdAt,
		_updatedAt,
	};
}

const pushTokenEndpoints = API.v1
	.post(
		'push.token',
		{
			summary: 'Create Push Token',
			tags: ['Push Notifications'],
			description: `### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Changed response to flat \`tokenType\` and \`tokenValue\`.       |
|0.60.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							type: 'gcm',
							value: 'TOKEN',
							appName: 'MyApp',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								result: {
									tokenType: 'gcm',
									tokenValue: 'TOKEN',
									appName: 'RocketAPP',
									userId: '52d5Rw8LT3TeDa59Z',
									enabled: true,
									createdAt: '2018-09-11T18:22:55.006Z',
									_updatedAt: '2018-09-11T18:22:55.006Z',
									_id: 'DMMjKG2hFoLvM2hk7',
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Token Param': {
							value: {
								success: false,
								error: "must have required property 'type' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			response: {
				200: ajv.compile<SuccessResult<{ result: PushTokenResult }>['body']>({
					additionalProperties: false,
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
						result: {
							type: 'object',
							description: 'The updated token data for this device',
							properties: {
								_id: {
									type: 'string',
								},
								tokenType: {
									type: 'string',
									enum: [...pushTokenTypes, 'voip'],
								},
								tokenValue: {
									type: 'string',
								},
								appName: {
									type: 'string',
								},
								userId: {
									type: 'string',
									nullable: true,
								},
								enabled: {
									type: 'boolean',
								},
								createdAt: {
									type: 'string',
								},
								_updatedAt: {
									type: 'string',
								},
							},
							additionalProperties: false,
						},
					},
					required: ['success', 'result'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			body: isPushTokenPOSTProps,
			authRequired: true,
		},
		async function action() {
			const { id, type, value, appName, voipToken } = this.bodyParams;

			const rawToken = this.request.headers.get('x-auth-token');
			if (!rawToken) {
				throw new ClientSafeError('error-authToken-param-not-valid', 'The required "authToken" header param is missing or invalid.');
			}
			const authToken = hashLoginToken(rawToken);

			const result = await Push.registerPushToken({
				...(id && { _id: id }),
				token: { [type]: value } as PushTokenTarget,
				authToken,
				appName,
				userId: this.userId,
				...(voipToken && { voipToken }),
			});

			return API.v1.success({ result: cleanTokenResult(result) });
		},
	)
	.delete(
		'push.token',
		{
			summary: 'Delete Push Token',
			tags: ['Push Notifications'],
			description: `Removes push token from the workspace.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.60.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							token: 'abc',
						},
					},
				},
				response: {
					400: {
						'Invalid Token Parameter': {
							value: {
								success: false,
								error: "must have required property 'token' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			response: {
				200: ajv.compile<void>({
					additionalProperties: false,
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
						},
					},
					required: ['success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
			body: isPushTokenDELETEProps,
			authRequired: true,
		},
		async function action() {
			const { token } = this.bodyParams;

			const doc = await PushToken.findOneByTokenAndUserId(token, this.userId, { projection: { tokenType: 1, authToken: 1 } });
			if (!doc) {
				return API.v1.notFound();
			}

			await PushToken.removeAllByTokenStringAndUserId(token, this.userId);

			if (doc.tokenType !== 'voip') {
				await PushToken.removeVoipTokensByUserIdAndAuthToken(this.userId, doc.authToken);
			}

			return API.v1.success();
		},
	);

const pushGetResponseSchema = ajv.compile<{
	data: { message: IMessage; notification: IPushNotificationConfig };
}>({
	type: 'object',
	properties: {
		data: {
			type: 'object',
			properties: {
				message: { type: 'object' },
				notification: {
					type: 'object',
					properties: {
						from: { type: 'string' },
						title: { type: 'string' },
						text: { type: 'string' },
						userId: { type: 'string' },
						badge: { type: 'number', nullable: true },
						sound: { type: 'string', nullable: true },
						priority: { type: 'number', nullable: true },
						payload: { type: 'object', nullable: true },
						notId: { type: 'number', nullable: true },
						gcm: {
							type: 'object',
							properties: {
								style: { type: 'string' },
								image: { type: 'string' },
							},
							required: ['style', 'image'],
							nullable: true,
						},
						apn: {
							type: 'object',
							properties: {
								category: { type: 'string' },
								topicSuffix: { type: 'string', nullable: true },
							},
							required: ['category'],
							nullable: true,
						},
					},
					required: ['from', 'title', 'text', 'userId'],
				},
			},
			required: ['message', 'notification'],
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['data', 'success'],
	additionalProperties: false,
});

const pushInfoResponseSchema = ajv.compile<{ pushGatewayEnabled: boolean; defaultPushGateway: boolean }>({
	type: 'object',
	properties: {
		pushGatewayEnabled: { type: 'boolean' },
		defaultPushGateway: { type: 'boolean' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['pushGatewayEnabled', 'defaultPushGateway', 'success'],
	additionalProperties: false,
});

const pushGetInfoEndpoints = API.v1
	.get(
		'push.get',
		{
			summary: 'Get Push Notification',
			tags: ['Push Notifications'],
			description: `Get push notification for a message.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.5.0            | Added       |`,
			examples: {
				query: {
					id: 'WkbwSntxt8D3jLp8G',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								data: {
									message: {
										_id: 'WkbwSntxt8D3jLp8G',
										rid: 'iu7jtPAhvEeAS5tNq',
										msg: 'fsfs',
										ts: '2021-10-22T14:29:23.581Z',
										u: {
											_id: 'd26x6zSkaPSe5gCyy',
											username: 'rodriq',
											name: 'Rodriq',
										},
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'fsfs',
													},
												],
											},
										],
										_updatedAt: '2021-10-22T14:29:23.603Z',
									},
									notification: {
										from: 'push',
										badge: 2,
										sound: 'default',
										priority: 10,
										title: '#vb',
										text: 'rodriq: fsfs',
										payload: {
											host: 'http://localhost:3000/',
											messageId: 'WkbwSntxt8D3jLp8G',
											notificationType: 'message',
											rid: 'iu7jtPAhvEeAS5tNq',
											sender: {
												_id: 'd26x6zSkaPSe5gCyy',
												username: 'rodriq',
												name: 'Rodriq',
											},
											senderName: 'rodriq',
											type: 'c',
											name: 'vb',
										},
										userId: 'd26x6zSkaPSe5gCyy',
										notId: 654494840,
										gcm: {
											style: 'inbox',
											image: 'http://localhost:3000/images/logo/android-chrome-192x192.png',
										},
										apn: {
											category: 'MESSAGE',
										},
									},
								},
								success: true,
							},
						},
					},
					400: {
						Example: {
							value: {
								success: false,
								error: "Match error: Missing key 'id'",
							},
						},
					},
				},
			},
			parameterDescriptions: {
				id: 'The message ID.',
			},
			authRequired: true,
			query: isPushGetProps,
			response: {
				200: pushGetResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { id } = this.queryParams;

			const receiver = await Users.findOneById(this.userId);
			if (!receiver) {
				throw new Error('error-user-not-found');
			}

			const message = await Messages.findOneById(id);
			if (!message) {
				throw new Error('error-message-not-found');
			}

			const room = await Rooms.findOneById(message.rid);
			if (!room) {
				throw new Error('error-room-not-found');
			}

			if (!(await canAccessRoomAsync(room, receiver))) {
				throw new Error('error-not-allowed');
			}

			const data = await PushNotification.getNotificationForMessageId({ receiver, room, message });

			return API.v1.success({ data });
		},
	)
	.get(
		'push.info',
		{
			summary: 'Get Push Info',
			tags: ['Push Notifications'],
			description: 'This endpoint returns the status of push gateway in your workspace.',
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								pushGatewayEnabled: true,
								defaultPushGateway: true,
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			response: {
				200: pushInfoResponseSchema,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const defaultGateway = (await Settings.findOneById('Push_gateway', { projection: { packageValue: 1 } }))?.packageValue;
			const defaultPushGateway = settings.get('Push_gateway') === defaultGateway;
			return API.v1.success({
				pushGatewayEnabled: Boolean(settings.get('Push_enable')),
				defaultPushGateway,
			});
		},
	);

const pushTestEndpoints = API.v1.post(
	'push.test',
	{
		summary: 'Test Push Notifications',
		tags: ['Push Notifications'],
		description: `Use this endpoint to test the push notifications configuration. The response indicates how many registered devices received the test notification.

To test successfully, make sure that you have logged into the workspace on the Rocket.Chat mobile app. By default, one request is allowed every 1000 milliseconds.

**Permission required**:
- \`test-push-notifications\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|8.8.0            | Added the \`message\` and \`params\` response fields. |`,
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							tokensCount: 1,
							message: 'Your_push_was_sent_to_s_devices',
							params: [1],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		rateLimiterOptions: {
			numRequestsAllowed: 1,
			intervalTimeInMS: 1000,
		},
		permissionsRequired: ['test-push-notifications'],
		body: ajv.compile<undefined>({ type: 'object', additionalProperties: false }),
		response: {
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			200: ajv.compile<{ tokensCount: number; message: string; params: number[] }>({
				type: 'object',
				properties: {
					tokensCount: { type: 'integer' },
					// The admin "send a test push" setting renders the outcome straight from this
					// response, so it carries the i18n key and its interpolation values.
					message: { type: 'string' },
					params: { type: 'array', items: { type: 'integer' } },
					success: {
						type: 'boolean',
						enum: [true],
					},
				},
				required: ['tokensCount', 'message', 'params', 'success'],
				additionalProperties: false,
			}),
		},
	},

	async function action() {
		if (settings.get('Push_enable') !== true) {
			throw new ClientSafeError('error-push-disabled', 'Push is disabled', {
				method: 'push_test',
			});
		}

		const tokensCount = await executePushTest(this.userId, this.user.username);
		return API.v1.success({ tokensCount, message: 'Your_push_was_sent_to_s_devices', params: [tokensCount] });
	},
);

type PushTestEndpoints = ExtractRoutesFromAPI<typeof pushTestEndpoints>;

type PushTokenEndpoints = ExtractRoutesFromAPI<typeof pushTokenEndpoints>;

type PushGetInfoEndpoints = ExtractRoutesFromAPI<typeof pushGetInfoEndpoints>;

type PushEndpoints = PushTestEndpoints & PushTokenEndpoints & PushGetInfoEndpoints;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends PushEndpoints {}
}
