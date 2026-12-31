import type { IInvite, IRoom } from '@rocket.chat/core-typings';
import {
	ajv,
	isFindOrCreateInviteParams,
	isUseInviteTokenProps,
	isValidateInviteTokenProps,
	isSendInvitationEmailParams,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { findOrCreateInvite } from '../../lib/rooms/invites/findOrCreateInvite';
import { listInvites } from '../../lib/rooms/invites/listInvites';
import { removeInvite } from '../../lib/rooms/invites/removeInvite';
import { sendInvitationEmail } from '../../lib/rooms/invites/sendInvitationEmail';
import { useInviteToken } from '../../lib/rooms/invites/useInviteToken';
import { validateInviteToken } from '../../lib/rooms/invites/validateInviteToken';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { documentedParameters } from '../lib/documentedParameters';

const removeInviteResponseSchema = ajv.compile<boolean>({
	type: 'boolean',
	enum: [true],
});

const useInviteTokenResponseSchema = ajv.compile<{
	room: { rid: IRoom['_id']; prid: IRoom['prid']; fname: IRoom['fname']; name: IRoom['name']; t: IRoom['t'] };
	success: boolean;
}>({
	type: 'object',
	properties: {
		room: {
			type: 'object',
			properties: {
				rid: { type: 'string' },
				prid: { type: 'string', nullable: true },
				fname: { type: 'string', nullable: true },
				name: { type: 'string', nullable: true },
				t: { type: 'string' },
			},
			required: ['rid', 't'],
			additionalProperties: false,
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['room', 'success'],
	additionalProperties: false,
});

const validateInviteTokenResponseSchema = ajv.compile<{ valid: boolean }>({
	type: 'object',
	properties: {
		valid: { type: 'boolean' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['valid', 'success'],
	additionalProperties: false,
});

const sendInvitationEmailResponseSchema = ajv.compile<{ success: boolean }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const invites = API.v1
	.get(
		'listInvites',
		{
			summary: 'List Invites',
			tags: ['Room Invites'],
			description: `Lists all of the invites on the workspace. 

<a href="https://docs.rocket.chat/docs/permissions" target="_blank">Permission</a> required: \`create-invite-links\``,
			examples: {
				response: {
					200: {
						Success: {
							value: [
								{
									_id: 'kDKQ3H',
									days: 1,
									maxUses: 1,
									rid: 's7CE842q9WtvLctD7',
									userId: 'sNiDqHit5nGAGFg8X',
									createdAt: '2019-12-20T03:31:56.774Z',
									expires: '2019-12-21T03:31:56.774Z',
									uses: 1,
									_updatedAt: '2019-12-20T03:33:40.065Z',
								},
								{
									_id: '99ScEP',
									days: 1,
									maxUses: 0,
									rid: 's7CE842q9WtvLctD7',
									userId: 'sNiDqHit5nGAGFg8X',
									createdAt: '2019-12-20T03:38:20.485Z',
									expires: '2019-12-21T03:38:20.485Z',
									uses: 0,
									_updatedAt: '2019-12-20T03:38:20.485Z',
								},
								{
									_id: 'Y5JKM4',
									days: 0,
									maxUses: 1,
									rid: 's7CE842q9WtvLctD7',
									userId: 'sNiDqHit5nGAGFg8X',
									createdAt: '2019-12-20T03:38:25.313Z',
									expires: null,
									uses: 1,
									_updatedAt: '2019-12-20T03:38:40.116Z',
								},
							],
						},
					},
				},
			},
			authRequired: true,
			response: {
				200: ajv.compile<IInvite[]>({
					type: 'array',
					items: {
						$ref: '#/components/schemas/IInvite',
					},
				}),
				401: ajv.compile({
					additionalProperties: false,
					type: 'object',
					properties: {
						error: {
							type: 'string',
						},
						status: {
							type: 'string',
							nullable: true,
						},
						message: {
							type: 'string',
							nullable: true,
						},
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['success', 'error'],
				}),
			},
		},

		async function () {
			const result = await listInvites(this.userId);
			return API.v1.success(result);
		},
	)
	.post(
		'findOrCreateInvite',
		{
			summary: 'Find or Create Invite',
			tags: ['Room Invites'],
			description: `Creates or return an existing invite with the specified parameters. 

<a href="https://docs.rocket.chat/docs/permissions" target="_blank">Permission</a> required: \`create-invite-links\``,
			examples: {
				body: {
					Example: {
						value: {
							rid: 'csFYrDeixJG7PnrAh',
							days: 10,
							maxUses: 0,
						},
					},
				},
				response: {
					200: {
						Success: {
							value: [
								{
									_id: 'kDKQ3H',
									days: 1,
									maxUses: 1,
									rid: 's7CE842q9WtvLctD7',
									userId: 'sNiDqHit5nGAGFg8X',
									createdAt: '2019-12-20T03:31:56.774Z',
									expires: '2019-12-21T03:31:56.774Z',
									uses: 1,
									_updatedAt: '2019-12-20T03:33:40.065Z',
								},
								{
									_id: '99ScEP',
									days: 1,
									maxUses: 0,
									rid: 's7CE842q9WtvLctD7',
									userId: 'sNiDqHit5nGAGFg8X',
									createdAt: '2019-12-20T03:38:20.485Z',
									expires: '2019-12-21T03:38:20.485Z',
									uses: 0,
									_updatedAt: '2019-12-20T03:38:20.485Z',
								},
								{
									_id: 'Y5JKM4',
									days: 0,
									maxUses: 1,
									rid: 's7CE842q9WtvLctD7',
									userId: 'sNiDqHit5nGAGFg8X',
									createdAt: '2019-12-20T03:38:25.313Z',
									expires: null,
									uses: 1,
									_updatedAt: '2019-12-20T03:38:40.116Z',
								},
							],
						},
					},
				},
			},
			authRequired: true,
			body: isFindOrCreateInviteParams,
			response: {
				200: ajv.compile<IInvite>({
					additionalProperties: false,
					type: 'object',
					properties: {
						_id: {
							type: 'string',
						},
						rid: {
							type: 'string',
						},
						userId: {
							type: 'string',
						},
						createdAt: {
							type: 'string',
						},
						_updatedAt: {
							type: 'string',
						},
						expires: {
							type: 'string',
							nullable: true,
						},
						url: {
							type: 'string',
						},
						maxUses: {
							type: 'number',
						},
						days: {
							type: 'number',
						},
						uses: {
							type: 'number',
						},
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['_id', 'rid', 'createdAt', 'maxUses', 'uses', 'userId', '_updatedAt', 'days', 'success'],
				}),
				400: ajv.compile({
					additionalProperties: false,
					type: 'object',
					properties: {
						error: {
							type: 'string',
						},
						stack: {
							type: 'string',
							nullable: true,
						},
						errorType: {
							type: 'string',
						},
						details: {
							type: 'object',
							nullable: true,
							properties: {
								rid: {
									type: 'string',
								},
								method: {
									type: 'string',
								},
							},
						},
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['success', 'errorType', 'error'],
				}),
				401: ajv.compile({
					additionalProperties: false,
					type: 'object',
					properties: {
						error: {
							type: 'string',
						},
						status: {
							type: 'string',
							nullable: true,
						},
						message: {
							type: 'string',
							nullable: true,
						},
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['success', 'error'],
				}),
			},
		},

		async function () {
			const { rid, days, maxUses } = this.bodyParams;

			return API.v1.success((await findOrCreateInvite(this.userId, { rid, days, maxUses })) as IInvite);
		},
	)
	.delete(
		'removeInvite/:_id',
		{
			summary: 'Delete Invite by ID',
			tags: ['Room Invites'],
			description: `Deletes an invite from the workspace.

<a href='https://docs.rocket.chat/docs/permissions' target='_blank'>Permission</a> required: \`create-invite-links\``,
			examples: {
				params: {
					_id: 'kDKQ3H',
				},
				response: {
					400: {
						'Invalid Invitation Id': {
							value: {
								success: false,
								error: 'Invalid Invitation _id [invalid-invitation-id]',
								errorType: 'invalid-invitation-id',
								details: {
									method: 'removeInvite',
								},
							},
						},
					},
				},
			},
			params: documentedParameters({ _id: z.string().describe('The invite ID to be deleted.') }),
			authRequired: true,
			response: {
				200: removeInviteResponseSchema,
				400: validateBadRequestErrorResponse,
				401: ajv.compile({
					type: 'object',
					properties: { error: { type: 'string' }, success: { type: 'boolean', enum: [false] } },
					required: ['success', 'error'],
					additionalProperties: false,
				}),
			},
		},
		async function action() {
			const { _id } = this.urlParams;
			return API.v1.success(await removeInvite(this.userId, { _id }));
		},
	)
	.post(
		'useInviteToken',
		{
			summary: 'Use Invite Token',
			tags: ['Room Invites'],
			description: `Uses an invite token to join a channel or room.

This endpoint also checks whether the user is banned from the target room before
allowing them to use the invite link. A banned user must be unbanned first
before they can join via an invite token.

### Changelog
| Version | Description |
|---------|--------|
| 8.4.0   | Added ban check — banned users can no longer join via invite token |`,
			examples: {
				body: {
					'Use Invite Token': {
						value: {
							token: 'R4VDXJ9KJZB8M2QW',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								room: {
									_id: 'sN9KJZX2aX7aXqB2a',
									name: 'general',
									topic: 'General discussion',
								},
								success: true,
							},
						},
					},
					400: {
						'User Is Banned': {
							value: {
								success: false,
								error: 'User is banned from this room',
								errorType: 'error-user-is-banned',
							},
						},
						'Invalid Token': {
							value: {
								success: false,
								error: 'Invalid invite token',
								errorType: 'error-invalid-token',
							},
						},
						'Token Expired': {
							value: {
								success: false,
								error: 'Invite token has expired',
								errorType: 'error-invite-token-expired',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isUseInviteTokenProps,
			response: {
				200: useInviteTokenResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { token } = this.bodyParams;
			// oxlint-disable-next-line react-hooks/rules-of-hooks
			return API.v1.success(await useInviteToken(this.userId, token));
		},
	)
	.post(
		'validateInviteToken',
		{
			summary: 'Validate Invite Token',
			tags: ['Room Invites'],
			authRequired: false,
			body: isValidateInviteTokenProps,
			response: {
				200: validateInviteTokenResponseSchema,
			},
		},
		async function action() {
			const { token } = this.bodyParams;
			try {
				return API.v1.success({ valid: Boolean(await validateInviteToken(token)) });
			} catch (_) {
				return API.v1.success({ valid: false });
			}
		},
	)
	.post(
		'sendInvitationEmail',
		{
			summary: 'Send Invitation Email',
			tags: ['Users'],
			description: 'Send workspace invitation emails using this endpoint.',
			examples: {
				body: {
					'Example 1': {
						value: {
							emails: ['example@example.com'],
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'emails' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isSendInvitationEmailParams,
			response: {
				200: sendInvitationEmailResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { emails } = this.bodyParams;
			try {
				return API.v1.success({ success: Boolean(await sendInvitationEmail(this.userId, emails)) });
			} catch (e: unknown) {
				return API.v1.failure({ error: e instanceof Error ? e.message : String(e) });
			}
		},
	);

type InvitesEndpoints = ExtractRoutesFromAPI<typeof invites>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends InvitesEndpoints {}
}
