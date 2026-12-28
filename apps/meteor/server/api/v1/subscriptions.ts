import { ClientSafeError } from '@rocket.chat/core-services';
import type { ISubscription } from '@rocket.chat/core-typings';
import { Rooms } from '@rocket.chat/models';
import {
	ajv,
	isSubscriptionsGetProps,
	isSubscriptionsGetOneProps,
	isSubscriptionsReadProps,
	isSubscriptionsUnreadProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { unreadMessages } from '../../lib/messaging/unread/unreadMessages';
import { readMessages } from '../../lib/readMessages';
import { getSubscriptions } from '../../publications/subscription';
import { API } from '../api';
import { getSubscriptionForUser } from '../lib/getSubscriptionForUser';

const subscriptionsGetResponseSchema = ajv.compile<{
	update: ISubscription[];
	remove: (Pick<ISubscription, '_id'> & { _deletedAt: Date })[];
}>({
	type: 'object',
	properties: {
		update: { type: 'array', items: { $ref: '#/components/schemas/ISubscription' } },
		remove: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string' },
					_deletedAt: { type: 'string', format: 'date-time' },
				},
				required: ['_id', '_deletedAt'],
				additionalProperties: false,
			},
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: true,
});

API.v1.get(
	'subscriptions.get',
	{
		summary: 'Get All Subscriptions',
		tags: ['Subscriptions'],
		description: `Get the room notification subscription details and the latest updates. Note that the unread counter value depends on your settings in the **Manage** > **Workspace** > <a href='https://docs.rocket.chat/docs/general' target='_blank'>**General**</a> section.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|8.8.0             | Added the \`threadDrafts\` field |
|0.60.0            | Added       |`,
		examples: {
			query: {
				updatedSince: '2017-11-25T15:08:17.248Z',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							update: [
								{
									t: 'c',
									ts: '2017-11-25T15:08:17.249Z',
									name: 'general',
									fname: null,
									rid: 'GENERAL',
									u: {
										_id: 'EoyAmF4mxx5HxJHJB',
										username: 'rocket.cat',
										name: 'Rocket Cat',
									},
									open: true,
									alert: true,
									unread: 1,
									userMentions: 1,
									groupMentions: 0,
									_updatedAt: '2017-11-25T15:08:17.249Z',
									_id: '5ALsG3QhpJfdMpyc8',
								},
							],
							remove: [],
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		query: isSubscriptionsGetProps,
		response: {
			200: subscriptionsGetResponseSchema,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { updatedSince } = this.queryParams;

		let updatedSinceDate: Date | undefined;
		if (updatedSince) {
			if (isNaN(Date.parse(updatedSince))) {
				throw new ClientSafeError('error-roomId-param-invalid', 'The "lastUpdate" query parameter must be a valid date.');
			}
			updatedSinceDate = new Date(updatedSince);
		}

		const result = await getSubscriptions(this.userId, updatedSinceDate);

		return API.v1.success(
			Array.isArray(result)
				? {
						update: result,
						remove: [],
					}
				: result,
		);
	},
);

const subscriptionsGetOneResponseSchema = ajv.compile<{ subscription: ISubscription | null }>({
	type: 'object',
	properties: {
		subscription: { oneOf: [{ $ref: '#/components/schemas/ISubscription' }, { type: 'null' }] },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['subscription', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'subscriptions.getOne',
	{
		summary: 'Get Subscription Room',
		tags: ['Subscriptions'],
		description: `Get the notification subscription details for a specific room. Pass \`userId\` to query another user's subscription (requires \`view-other-user-channels\`). Note that the unread counter value depends on your settings at the **Manage** > **Workspace** > <a href='https://docs.rocket.chat/docs/general' target='_blank'>**General**</a> section.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.3.0             | Added optional \`userId\` query parameter (requires \`view-other-user-channels\` for another user) and fixed the 200 response example. |
|8.8.0             | Added the \`threadDrafts\` field |
|0.63.0            | Added       |`,
		examples: {
			query: {
				roomId: 'ByehQjC44FwMeiLbX',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							subscription: {
								_id: '5ALsG3QhpJfdMpyc8',
								rid: 'ByehQjC44FwMeiLbX',
								ts: '2017-11-25T15:08:17.249Z',
								name: 'general',
								t: 'c',
								open: true,
								alert: false,
								unread: 0,
								userMentions: 0,
								groupMentions: 0,
								_updatedAt: '2017-11-25T15:08:17.249Z',
								u: {
									_id: 'EoyAmF4mxx5HxJHJB',
									username: 'rocket.cat',
									name: 'Rocket Cat',
								},
							},
							success: true,
						},
					},
				},
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							error: "must have required property 'roomId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
				403: {
					'Forbidden': {
						value: {
							success: false,
							error: 'Not allowed',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		query: isSubscriptionsGetOneProps,
		response: {
			200: subscriptionsGetOneResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomId, userId } = this.queryParams;

		if (!roomId) {
			return API.v1.failure("The 'roomId' param is required");
		}

		const result = await getSubscriptionForUser(roomId, this.userId, userId);
		if (!result.allowed) {
			return API.v1.forbidden('Not allowed');
		}

		return API.v1.success({
			subscription: result.subscription,
		});
	},
);

/**
  This API is suppose to mark any room as read.

	Method: POST
	Route: api/v1/subscriptions.read
	Params:
		- rid: The rid of the room to be marked as read.
		- roomId: Alternative for rid.
 */
const voidSuccessResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

API.v1.post(
	'subscriptions.read',
	{
		summary: 'Mark Channel as Read',
		tags: ['Subscriptions'],
		description: `### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.11.0            | \`roomId\` can be used as argument instead of \`rid\`.       |
|0.61.0            | Added       |`,
		examples: {
			body: {
				RoomId: {
					value: {
						roomId: 'L6su9mxwdDkvdSaT9hvzu8z6mHFigiXy6Y',
					},
				},
				Rid: {
					value: {
						rid: 'L6su9mxwdDkvdSaT9hvzu8z6mHFigiXy6Y',
					},
				},
			},
			response: {
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							error: `must have required property 'rid'
 must have required property 'roomId'
 must match a schema in anyOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isSubscriptionsReadProps,
		response: {
			200: voidSuccessResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { readThreads = false } = this.bodyParams;
		const roomId = 'rid' in this.bodyParams ? this.bodyParams.rid : this.bodyParams.roomId;

		const room = await Rooms.findOneById(roomId);
		if (!room) {
			throw new Error('error-invalid-subscription');
		}

		await readMessages(room, this.userId, readThreads);

		return API.v1.success();
	},
);

API.v1.post(
	'subscriptions.unread',
	{
		summary: 'Mark Channel as Unread',
		tags: ['Subscriptions'],
		description: `Mark messages as unread by room ID or from a message. 
### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.65.0            | Added       |`,
		examples: {
			body: {
				'Example': {
					value: {
						roomId: 'L6su9mxwdDkvdSaT9hvzu8z6mHFigiXy6Y',
					},
				},
				'Example 2': {
					value: {
						firstUnreadMessage: {
							_id: 'L6su9mxwdDkvdSaT9hvzu8z6mHFigiXy6Y',
						},
					},
				},
			},
			response: {
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							error: `must have required property 'roomId'
 must have required property 'firstUnreadMessage'
 must match a schema in anyOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isSubscriptionsUnreadProps,
		response: {
			200: voidSuccessResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		await unreadMessages(
			this.userId,
			'firstUnreadMessage' in this.bodyParams ? this.bodyParams.firstUnreadMessage : undefined,
			'roomId' in this.bodyParams ? this.bodyParams.roomId : undefined,
		);

		return API.v1.success();
	},
);
