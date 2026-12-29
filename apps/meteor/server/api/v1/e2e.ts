import type { IRoom, ISubscription, IUser, IUserE2EKey, IUserE2EPublicKey } from '@rocket.chat/core-typings';
import { Rooms, Subscriptions, Users } from '@rocket.chat/models';
import {
	ajv,
	validateUnauthorizedErrorResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	isE2eSetRoomKeyIdProps,
	ise2eGetUsersOfRoomWithoutKeyParamsGET,
	ise2eUpdateGroupKeyParamsPOST,
	isE2EFetchUsersWaitingForGroupKeyProps,
	isE2EProvideUsersGroupKeyProps,
	isE2EResetRoomKeyProps,
	ise2eSetUserPublicAndPrivateKeysParamsPOST,
	isE2eUserKeyProps,
	e2eUserKeySchema,
} from '@rocket.chat/rest-typings';
import ExpiryMap from 'expiry-map';

import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { handleSuggestedGroupKey } from '../../lib/e2e/functions/handleSuggestedGroupKey';
import { getRoomKeyType, listE2EKeys, RSA_KEY_TYPE } from '../../lib/e2e/functions/listE2EKeys';
import { provideUsersSuggestedGroupKeys } from '../../lib/e2e/functions/provideUsersSuggestedGroupKeys';
import { resetRoomKey } from '../../lib/e2e/functions/resetRoomKey';
import { notifyOnRoomChangedById } from '../../lib/notifyListener';
import { getUsersOfRoomWithoutKeyMethod } from '../../meteor-methods/platform/getUsersOfRoomWithoutKey';
import { requestSubscriptionKeysMethod } from '../../meteor-methods/platform/requestSubscriptionKeys';
import { setRoomKeyIDMethod } from '../../meteor-methods/platform/setRoomKeyID';
import { setUserPublicAndPrivateKeysMethod } from '../../meteor-methods/platform/setUserPublicAndPrivateKeys';
import { updateGroupKey } from '../../meteor-methods/platform/updateGroupKey';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

// After 10s the room lock will expire, meaning that if for some reason the process never completed
// The next reset will be available 10s after
const LockMap = new ExpiryMap<string, boolean>(10000);

const isRoomKeyTypeUpgrade = async (rid: string, userId: string, e2eKey: string, currentE2eKeyId?: string): Promise<boolean> => {
	const type = getRoomKeyType(e2eKey);
	const newKeysType = settings.get('E2E_Enable_Post_Quantum') ? 'xwing' : RSA_KEY_TYPE;
	if (!currentE2eKeyId || type === RSA_KEY_TYPE || type !== newKeysType) {
		return false;
	}

	const room = await Rooms.findOneById<Pick<IRoom, 'e2eKeyType'>>(rid, { projection: { e2eKeyType: 1 } });
	if (room?.e2eKeyType === type) {
		return false;
	}

	const subscription = await Subscriptions.findOneByRoomIdAndUserId<Pick<ISubscription, 'E2EKey'>>(rid, userId, {
		projection: { E2EKey: 1 },
	});
	return Boolean(subscription?.E2EKey);
};

const E2eUserPublicKeysSchema = {
	type: 'array',
	items: {
		type: 'object',
		properties: {
			type: { type: 'string' },
			public_key: { type: 'string' },
		},
		required: ['type', 'public_key'],
	},
};

const e2eEndpoints = API.v1
	.post(
		'e2e.setRoomKeyID',
		{
			summary: 'Set Room E2E Key',
			tags: ['E2E'],
			description: `Sets the ID of the E2E key of a room that has no key. With \`key\`, the room key encrypted for the authenticated user, the same request also stores that key for the user.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Added \`key\`. |`,
			examples: {
				body: {
					Example: {
						value: {
							rid: 'wCiXndNp5NqNY3uCc',
							keyID: 'my-UniQu3_ke4_Id',
							key: 'M4-Ubd4T3d-k39',
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'E2E Key Exists': {
							value: {
								success: false,
								error: 'E2E Key ID already exists [error-room-e2e-key-already-exists]',
								errorType: 'error-room-e2e-key-already-exists',
								details: {
									method: 'e2e.setRoomKeyID',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			body: isE2eSetRoomKeyIdProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},

		async function action() {
			const { rid, keyID, key } = this.bodyParams;

			await setRoomKeyIDMethod(this.userId, rid, keyID, key && getRoomKeyType(key));
			if (key) {
				await updateGroupKey(rid, this.userId, key, this.userId);
			}

			return API.v1.success();
		},
	)
	.post(
		'e2e.requestSubscriptionKeys',
		{
			summary: 'Request Subscription Keys',
			tags: ['E2E'],
			description: `Requests the E2E encryption keys for the rooms the authenticated user is subscribed to. The user joins the queue of each room, and the clients of the members who have the key share it. This endpoint replaces the \`e2e.requestSubscriptionKeys\` DDP method, which was removed in 9.0.0. 

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | The user joins the queue of each room whose key is missing. Before, a request could get no answer. |
| 8.6.0   | Added       |`,
			authRequired: true,
			response: {
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},

		async function action() {
			await requestSubscriptionKeysMethod(this.userId);

			return API.v1.success();
		},
	)
	.get(
		'e2e.fetchMyKeys',
		{
			summary: 'Get E2E Keys',
			tags: ['E2E'],
			description: `Retrieves E2E keys of logged in user.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | The response includes \`keys\`, the list of all the key pairs of the user, each with its \`type\`. \`public_key\` and \`private_key\` are deprecated: use the \`rsa\` item of \`keys\`. |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								public_key:
									'{"alg":"RSA-OAEP-256","e":"AQAB","ext":true,"key_ops":["encrypt"],"kty":"RSA","n":"oP23XEagSGIdo18Yc7TUwsM1qoRDa-pMg64lEctMQ6Dx-Q"}',
								private_key:
									'{"$binary":"2j5AaYO39PcQNK7lT3h5Zv7j7y3rVKsqlERVgty+Z2pjzuG5pCMnx63WFJCrt8Sx2KDwWvYycGs0V5TzXJhKFEpE3l5hpoP51wO1Xztnfl9TdVtCZ5ERSDhXp+t3ays0QLdD2EtZu9M+Ffgiy2gqTasB0UFXAZyDA=="}',
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			query: undefined,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{ public_key?: string; private_key?: string; keys?: IUserE2EKey[] }>({
					type: 'object',
					properties: {
						public_key: { type: 'string', deprecated: true },
						private_key: { type: 'string', deprecated: true },
						keys: { type: 'array', items: e2eUserKeySchema },
					},
				}),
			},
		},
		async function action() {
			const { public_key, private_key, keys }: { public_key?: string; private_key?: string; keys?: IUserE2EKey[] } =
				await Users.fetchKeysByUserId(this.userId);
			if (!public_key || !private_key) {
				return API.v1.success({});
			}

			return API.v1.success({ public_key, private_key, keys: listE2EKeys({ public_key, private_key }, keys) });
		},
	)
	.get(
		'e2e.getUsersOfRoomWithoutKey',
		{
			summary: 'Get Users of Room Without E2E key',
			tags: ['E2E'],
			description: `Retrieves user IDs Of room without E2E key.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | The \`e2e\` object of each user includes \`keys\`, with the type and the public key of each key pair of the user. \`public_key\` is deprecated: use the \`rsa\` item of \`keys\`. |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								users: [
									{
										_id: 'XycfA5CetCPuEjqxw',
										e2e: {
											public_key:
												'{"alg":"RSA-OAEP-256","e":"AQAB","ext":true,"key_ops":["encrypt"],"kty":"RSA","n":"oMO9ydjRxD3JzcAgMvyBZAc_pIOBIxOLVUChZ8mB3JNtLREC751hHT-WPZVZquWA6X4CihHejFfpIyAD_w-0MIToudTGO-f1aeE4Wc9-SBKjSQPphCuZMTwZ7iRtfUwHeGy5yM94uQPp07sEi9BmJSZqHscHc-6G520MyBhNU6uznQf-Sp85Q4etl4Ifs09khM-VMnBqKwh2QJx8w0880Vc3Zufve6udg0aSQ"}',
										},
									},
								],
								success: true,
							},
						},
					},
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Invalid Room': {
							value: {
								success: false,
								error: 'Invalid room [error-invalid-room]',
								errorType: 'error-invalid-room',
								details: {
									method: 'e2e.getUsersOfRoomWithoutKey',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			query: ise2eGetUsersOfRoomWithoutKeyParamsGET,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{
					users: Pick<IUser, '_id' | 'e2e'>[];
				}>({
					type: 'object',
					properties: {
						users: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									_id: { type: 'string' },
									e2e: {
										type: 'object',
										properties: {
											private_key: { type: 'string', deprecated: true },
											public_key: { type: 'string', deprecated: true },
											keys: E2eUserPublicKeysSchema,
										},
									},
								},
								required: ['_id'],
							},
						},
					},
					required: ['users'],
				}),
			},
		},

		async function action() {
			const { rid } = this.queryParams;

			const result = await getUsersOfRoomWithoutKeyMethod(this.userId, rid);

			return API.v1.success(result);
		},
	)
	.post(
		'e2e.rejectSuggestedGroupKey',
		{
			summary: 'Reject Suggested Group Key',
			tags: ['E2E'],
			description: `Rejects the E2E group key that another room member suggested for the authenticated user in an encrypted room. The suggested key and suggested previous room keys are discarded, and the user is added back to the room's queue of users waiting for a key.

### Changelog
| Version | Description |
| ------- | ------------|
| 6.0.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							rid: 'wCiXndNp5NqNY3uCc',
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'rid'",
								errorType: 'error-invalid-params',
							},
						},
						'Subscription Not Found': {
							value: {
								success: false,
								error: 'Subscription not found [error-subscription-not-found]',
								errorType: 'error-subscription-not-found',
								details: {
									method: 'e2e.rejectSuggestedGroupKey',
								},
							},
						},
						'No Suggested Key': {
							value: {
								success: false,
								error: 'No suggested key available [error-no-suggested-key-available]',
								errorType: 'error-no-suggested-key-available',
								details: {
									method: 'e2e.rejectSuggestedGroupKey',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			body: ise2eGetUsersOfRoomWithoutKeyParamsGET,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},

		async function action() {
			const { rid } = this.bodyParams;

			await handleSuggestedGroupKey('reject', rid, this.userId, 'e2e.rejectSuggestedGroupKey');

			return API.v1.success();
		},
	)
	.post(
		'e2e.acceptSuggestedGroupKey',
		{
			summary: 'Accept Suggested Group Key',
			tags: ['E2E'],
			description: `Accepts the E2E group key that another room member suggested for the authenticated user in an encrypted room. The suggested key becomes the user's room key, and the user is removed from the room's queue of users waiting for a key. If the user has no previous room keys, the suggested previous room keys are also saved.

### Changelog
| Version | Description |
| ------- | ------------|
| 6.0.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							rid: 'wCiXndNp5NqNY3uCc',
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'rid'",
								errorType: 'error-invalid-params',
							},
						},
						'Subscription Not Found': {
							value: {
								success: false,
								error: 'Subscription not found [error-subscription-not-found]',
								errorType: 'error-subscription-not-found',
								details: {
									method: 'e2e.acceptSuggestedGroupKey',
								},
							},
						},
						'No Suggested Key': {
							value: {
								success: false,
								error: 'No suggested key available [error-no-suggested-key-available]',
								errorType: 'error-no-suggested-key-available',
								details: {
									method: 'e2e.acceptSuggestedGroupKey',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			body: ise2eGetUsersOfRoomWithoutKeyParamsGET,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},

		async function action() {
			const { rid } = this.bodyParams;

			await handleSuggestedGroupKey('accept', rid, this.userId, 'e2e.acceptSuggestedGroupKey');

			return API.v1.success();
		},
	)
	.get(
		'e2e.fetchUsersWaitingForGroupKey',
		{
			summary: 'Get Users Waiting for Group Key',
			tags: ['E2E'],
			description: `Retrieves, for each of the specified encrypted rooms, the members who are waiting for the room's E2E key and have an E2E public key. Members who already have a room key or a suggested key are not returned, and the authenticated user is excluded. Up to 50 users are returned per room, first the users who have a post-quantum key, and rooms with no waiting users are left out of the response.

If E2E encryption is disabled in the workspace, \`usersWaitingForE2EKeys\` is an empty object.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Each user includes \`keys\`, with the type and the public key of each key pair of the user. \`public_key\` is deprecated: use the \`rsa\` item of \`keys\`. |
| 6.10.0  | Added       |`,
			examples: {
				query: {
					roomIds: ['wCiXndNp5NqNY3uCc'],
				},
				response: {
					200: {
						'Success Example': {
							value: {
								usersWaitingForE2EKeys: {
									wCiXndNp5NqNY3uCc: [
										{
											_id: 'XycfA5CetCPuEjqxw',
											public_key:
												'{"alg":"RSA-OAEP-256","e":"AQAB","ext":true,"key_ops":["encrypt"],"kty":"RSA","n":"oMO9ydjRxD3JzcAgMvyBZAc_pIOBIxOLVUChZ8mB3JNtLREC751hHT"}',
										},
									],
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'roomIds'",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			query: isE2EFetchUsersWaitingForGroupKeyProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{
					usersWaitingForE2EKeys: Record<IRoom['_id'], { _id: IUser['_id']; public_key: string; keys?: IUserE2EPublicKey[] }[]>;
				}>({
					type: 'object',
					properties: {
						usersWaitingForE2EKeys: {
							type: 'object',
							additionalProperties: {
								type: 'array',
								items: {
									type: 'object',
									properties: {
										_id: { type: 'string' },
										public_key: { type: 'string', deprecated: true },
										keys: E2eUserPublicKeysSchema,
									},
									required: ['_id', 'public_key'],
								},
							},
						},
					},
					required: ['usersWaitingForE2EKeys'],
				}),
			},
		},

		async function action() {
			if (!settings.get('E2E_Enable')) {
				return API.v1.success({ usersWaitingForE2EKeys: {} });
			}

			const { roomIds = [] } = this.queryParams;
			const usersWaitingForE2EKeys = (await Subscriptions.findUsersWithPublicE2EKeyByRids(roomIds, this.userId).toArray()).reduce<
				Record<string, { _id: string; public_key: string; keys?: IUserE2EPublicKey[] }[]>
			>(
				(acc, { rid, users }) => ({
					[rid]: users.map(({ _id, public_key, keys }) => ({ _id, public_key, keys: listE2EKeys({ public_key }, keys) })),
					...acc,
				}),
				{},
			);

			return API.v1.success({
				usersWaitingForE2EKeys,
			});
		},
	)

	.post(
		'e2e.updateGroupKey',
		{
			summary: 'Update User E2E Key in Room',
			tags: ['E2E'],
			description: `Sets the E2E key of the authenticated user in an encrypted room. When \`uid\` is another member, the key is suggested to that member instead, unless they already have the room key.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Ignores a key for another member who already has the room key |`,
			examples: {
				body: {
					Example: {
						value: {
							uid: 'd26x6zSkaPSe5gCyy',
							rid: '9R1V4t3_k3Y',
							key: 'M4-Ubd4T3d-k39',
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'rid' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: ise2eUpdateGroupKeyParamsPOST,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},
		async function action() {
			const { uid, rid, key } = this.bodyParams;

			await updateGroupKey(rid, uid, key, this.userId);

			return API.v1.success();
		},
	)
	.post(
		'e2e.provideUsersSuggestedGroupKeys',
		{
			summary: 'Provide Suggested Group Keys to Users',
			tags: ['E2E'],
			description: `Suggests E2E group keys to members of encrypted rooms who are waiting for a key. For each room, list the users and the room key encrypted with each user's public key. Each user then accepts or rejects the suggested key. The users are removed from the room's queue of users waiting for a key.

Rooms that the authenticated user can't access are skipped, and users who aren't members of a room or who already have its key are ignored. If E2E encryption is disabled in the workspace, the request succeeds without making any changes.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Ignores users who already have the room key |
| 6.10.0  | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							usersSuggestedGroupKeys: {
								wCiXndNp5NqNY3uCc: [
									{
										_id: 'XycfA5CetCPuEjqxw',
										key: '8ee4c64e1012bm9lbmNyeXB0ZWQta2V5',
										oldKeys: [
											{
												e2eKeyId: '3f2a9c1b7d4e',
												ts: '2026-01-15T10:30:00.000Z',
												E2EKey: '3f2a9c1b7d4eb2xkLWVuY3J5cHRlZC1rZXk',
											},
										],
									},
								],
							},
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'usersSuggestedGroupKeys'",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isE2EProvideUsersGroupKeyProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},

		async function action() {
			if (!settings.get('E2E_Enable')) {
				return API.v1.success();
			}

			await provideUsersSuggestedGroupKeys(this.userId, this.bodyParams.usersSuggestedGroupKeys);

			return API.v1.success();
		},
	)
	// This should have permissions
	.post(
		'e2e.resetRoomKey',
		{
			summary: 'Reset Room E2E Key',
			tags: ['E2E'],
			description: `Resets the E2E key of an encrypted room. For every member who has a key for the room, the current key is moved to their previous room keys, and the latest 10 previous keys are kept. Members other than the authenticated user are added to the room's queue of users waiting for the new key, up to 50 members. The new key is set for the authenticated user.

The authenticated user must have E2E keys, and the room must already be encrypted. Only one reset can run for a room at a time.

With \`currentE2eKeyId\`, the reset applies only while that value is the key ID of the room. A second reset with the same value fails.

Permission required: \`toggle-room-e2e-encryption\`. A member without this permission can reset the key one time, to replace their RSA room key with a post-quantum room key. For this, the request must include \`currentE2eKeyId\`.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Added \`currentE2eKeyId\`. A member without the permission can replace an RSA room key with a post-quantum room key. |
|9.0.0            | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
| 8.3.0   | The \`403\` response returns \`error-not-allowed\` instead of \`unauthorized\` |
| 7.0.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							rid: 'wCiXndNp5NqNY3uCc',
							e2eKey: '9b7c2e4f1a6dbmV3LWVuY3J5cHRlZC1rZXk',
							e2eKeyId: '9b7c2e4f1a6d',
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'e2eKeyId'",
								errorType: 'error-invalid-params',
							},
						},
						'Reset in Progress': {
							value: {
								success: false,
								error: 'error-e2e-key-reset-in-progress',
							},
						},
						'Reset Failed': {
							value: {
								success: false,
								error: 'error-e2e-key-reset-failed',
							},
						},
					},
					403: {
						'No Room Access': {
							value: {
								success: false,
								error: 'error-not-allowed',
								errorType: 'error-forbidden',
							},
						},
						'Permission Error': {
							value: {
								success: false,
								error: 'error-not-allowed',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isE2EResetRoomKeyProps,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<void>({
					type: 'object',
				}),
			},
		},

		async function action() {
			const { rid, e2eKey, e2eKeyId, currentE2eKeyId } = this.bodyParams;
			if (
				!(await hasPermissionAsync(this.user, 'toggle-room-e2e-encryption', rid)) &&
				!(await isRoomKeyTypeUpgrade(rid, this.userId, e2eKey, currentE2eKeyId))
			) {
				return API.v1.forbidden('User does not have the permissions required for this action');
			}
			if (LockMap.has(rid)) {
				throw new Error('error-e2e-key-reset-in-progress');
			}

			LockMap.set(rid, true);

			if (!(await canAccessRoomIdAsync(rid, this.userId))) {
				throw new Error('error-not-allowed');
			}

			try {
				await resetRoomKey(rid, this.userId, e2eKey, e2eKeyId, currentE2eKeyId);
				return API.v1.success();
			} catch (e) {
				console.error(e);
				return API.v1.failure('error-e2e-key-reset-failed');
			} finally {
				LockMap.delete(rid);
			}
		},
	)
	.post(
		'e2e.setUserPublicAndPrivateKeys',
		{
			summary: 'Set User Key',
			tags: ['E2E'],
			description: `Sets the E2E keys of the authenticated user. Send the RSA key pair as the \`rsa\` item of \`keys\`, or in the deprecated \`public_key\` and \`private_key\`. If the request has both, the server uses \`keys\`. The request must have a key pair of each \`type\` that the user has. If a \`type\` is missing, the request fails with \`error-e2e-keys-missing\` and no key changes, because one password protects all the private keys.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Accepts \`keys\`, a list of key pairs, each with its \`type\`. \`public_key\` and \`private_key\` are deprecated: use the \`rsa\` item of \`keys\`. The request fails when it does not have a key pair of each \`type\` that the user has. |`,
			examples: {
				body: {
					Example: {
						value: {
							keys: [{ type: 'rsa', public_key: 'My-9UbLiK-k34', private_key: '9R1V4t3_k3Y' }],
						},
					},
				},
				response: {
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: 'The RSA key pair is required [error-invalid-params]',
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: ise2eSetUserPublicAndPrivateKeysParamsPOST,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
					additionalProperties: false,
				}),
				401: validateUnauthorizedErrorResponse,
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { public_key, private_key, force, keys } = this.bodyParams;

			await setUserPublicAndPrivateKeysMethod(this.userId, {
				public_key,
				private_key,
				force,
				keys,
			});

			return API.v1.success();
		},
	)
	.post(
		'e2e.addUserKey',
		{
			summary: 'Add User Key',
			tags: ['E2E'],
			description: `Adds a key pair to the list of the key pairs of the authenticated user. The only \`type\` is \`xwing\`. The list keeps one key pair for each \`type\`. When the list already has a key pair of the \`type\`, the list does not change. The response has the key pair that the list keeps for the \`type\`. When the key pair is added, the user enters the queue of each encrypted room for which the user has no room key.

### Changelog
| Version | Description |
| ------- | ------------|
| 9.3.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							type: 'xwing',
							public_key: 'My-9UbLiK-k34',
							private_key: '9R1V4t3_k3Y',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								key: {
									type: 'xwing',
									public_key: 'My-9UbLiK-k34',
									private_key: '9R1V4t3_k3Y',
								},
								success: true,
							},
						},
					},
					400: {
						'Invalid Params': {
							value: {
								success: false,
								error: "must have required property 'type' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isE2eUserKeyProps,
			response: {
				200: ajv.compile<{ key: IUserE2EKey }>({
					type: 'object',
					properties: {
						key: e2eUserKeySchema,
						success: { type: 'boolean', enum: [true] },
					},
					required: ['key', 'success'],
					additionalProperties: false,
				}),
				401: validateUnauthorizedErrorResponse,
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const { type, public_key, private_key } = this.bodyParams;

			const { modifiedCount } = await Users.addE2EKeyByUserIdIfTypeNotSet(this.userId, { type, public_key, private_key });
			if (modifiedCount) {
				const roomIds = await Rooms.getSubscribedRoomIdsWithoutE2EKeys(this.userId);
				await Rooms.removeUserFromE2EEQueue(this.userId);
				await Rooms.addUserIdToE2EEQueueByRoomIds(roomIds, this.userId);
				void notifyOnRoomChangedById(roomIds);
			}

			const user = await Users.findOneById<Pick<IUser, 'e2e'>>(this.userId, { projection: { 'e2e.keys': 1 } });
			const key = user?.e2e?.keys?.find((key) => key.type === type);
			if (!key) {
				return API.v1.failure('error-invalid-user');
			}

			return API.v1.success({ key });
		},
	);

/**
 * @openapi
 *  /api/v1/e2e.setUserPublicAndPrivateKeys:
 *    post:
 *      description: Sets the end-to-end encryption keys for the authenticated user
 *      security:
 *        - autenticated: {}
 *      requestBody:
 *        description: A tuple containing the public and the private keys
 *        content:
 *          application/json:
 *            schema:
 *              type: object
 *              properties:
 *                public_key:
 *                  type: string
 *                private_key:
 *                  type: string
 *                force:
 *                  type: boolean
 *      responses:
 *        200:
 *          content:
 *            application/json:
 *              schema:
 *                $ref: '#/components/schemas/ApiSuccessV1'
 *        default:
 *          description: Unexpected error
 *          content:
 *            application/json:
 *              schema:
 *                $ref: '#/components/schemas/ApiFailureV1'
 */

type E2eEndpoints = ExtractRoutesFromAPI<typeof e2eEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends E2eEndpoints {}
}
