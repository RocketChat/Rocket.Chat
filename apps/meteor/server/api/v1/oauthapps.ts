import type { IOAuthApps } from '@rocket.chat/core-typings';
import { OAuthApps } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	validateUnauthorizedErrorResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
} from '@rocket.chat/rest-typings';

import { addOAuthApp } from '../../lib/auth/oauth2-server/addOAuthApp';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { deleteOAuthApp } from '../../meteor-methods/auth/deleteOAuthApp';
import { updateOAuthApp } from '../../meteor-methods/auth/updateOAuthApp';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

type DeleteOAuthAppParams = {
	appId: string;
};

const DeleteOAuthAppParamsSchema = {
	type: 'object',
	properties: {
		appId: {
			type: 'string',
		},
	},
	required: ['appId'],
	additionalProperties: false,
};

const isDeleteOAuthAppParams = ajv.compile<DeleteOAuthAppParams>(DeleteOAuthAppParamsSchema);

export type OauthAppsAddParams = {
	name: string;
	active: boolean;
	redirectUri: string;
};

const OauthAppsAddParamsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
		},
		active: {
			type: 'boolean',
		},
		redirectUri: {
			type: 'string',
		},
	},
	required: ['name', 'active', 'redirectUri'],
	additionalProperties: false,
};

const isOauthAppsAddParams = ajv.compile<OauthAppsAddParams>(OauthAppsAddParamsSchema);

type UpdateOAuthAppParams = {
	appId: string;
	name: string;
	active: boolean;
	clientId?: string | undefined;
	clientSecret?: string | undefined;
	redirectUri: string;
};

const UpdateOAuthAppParamsSchema = {
	type: 'object',
	properties: {
		appId: {
			type: 'string',
		},
		name: {
			type: 'string',
		},
		active: {
			type: 'boolean',
		},
		redirectUri: {
			type: 'string',
		},
	},
	required: ['appId', 'name', 'active', 'redirectUri'],
	additionalProperties: false,
};

const isUpdateOAuthAppParams = ajv.compile<UpdateOAuthAppParams>(UpdateOAuthAppParamsSchema);

type OauthAppsGetParams = { clientId: string } | { _id: string };

const oauthAppsGetParamsSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				_id: {
					type: 'string',
				},
			},
			required: ['_id'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				clientId: {
					type: 'string',
				},
			},
			required: ['clientId'],
			additionalProperties: false,
		},
	],
};

const isOauthAppsGetParams = ajvQuery.compile<OauthAppsGetParams>(oauthAppsGetParamsSchema);

const oauthAppsEndpoints = API.v1
	.get(
		'oauth-apps.list',
		{
			summary: 'Get List of OAuth Apps',
			tags: ['OAuth Apps'],
			parameterDescriptions: {
				uid: 'Accepted for compatibility; not used by this endpoint.',
			},
			description: `Use this endpoint to get the list of apps. Permission required: \`manage-oauth-apps\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.4.0            | Added       |`,
			examples: {
				response: {
					200: {
						'Success Example': {
							value: {
								oauthApps: [
									{
										_id: 'zapier',
										name: 'Zapier',
										active: true,
										clientId: 'zapier',
										clientSecret: 'RTK6TlndaCIolhQhZ7_KHIGOKj41RnlaOq_o-7JKwLr',
										redirectUri: 'https://zapier.com/dashboard/auth/oauth/return/RocketChatDevAPI/',
										_createdAt: '2019-10-17T22:55:32.787Z',
										_createdBy: {
											_id: 'system',
											username: 'system',
										},
										_updatedAt: '2019-10-17T22:55:32.787Z',
									},
								],
								success: true,
							},
						},
					},
				},
			},
			authRequired: true,
			query: ajvQuery.compile<{ uid?: string }>({
				type: 'object',
				properties: {
					uid: {
						type: 'string',
					},
				},
				additionalProperties: false,
			}),
			permissionsRequired: ['manage-oauth-apps'],
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<{ oauthApps: IOAuthApps[] }>({
					type: 'object',
					properties: {
						oauthApps: {
							type: 'array',
							items: {
								$ref: '#/components/schemas/IOAuthApps',
							},
						},
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['oauthApps', 'success'],
					additionalProperties: false,
				}),
			},
		},

		async function action() {
			return API.v1.success({
				oauthApps: await OAuthApps.find().toArray(),
			});
		},
	)
	.post(
		'oauth-apps.delete',
		{
			summary: 'Delete OAuth App',
			tags: ['OAuth Apps'],
			description: 'Permission required: `manage-oauth-apps`',
			examples: {
				response: {
					200: {
						Success: {
							value: {
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'appId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'Application not found [error-application-not-found]',
								errorType: 'error-application-not-found',
								details: {
									method: 'deleteOAuthApp',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			body: isDeleteOAuthAppParams,
			permissionsRequired: ['manage-oauth-apps'],
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<boolean>({ type: 'boolean' }),
			},
		},

		async function action() {
			const { appId } = this.bodyParams;

			const result = await deleteOAuthApp(this.userId, appId);

			return API.v1.success(result);
		},
	)
	.post(
		'oauth-apps.create',
		{
			summary: 'Create OAuth App',
			tags: ['OAuth Apps'],
			description:
				"Create an app to log in to third-party applications. For details, you can refer to the <a href='https://docs.rocket.chat/docs/third-party-login' target='_blank'> Third-party login user guide</a>. Permission required: `manage-oauth-apps`'",
			examples: {
				body: {
					'Example 1': {
						value: {
							name: 'test-oauth-app',
							redirectUri: 'https://testuri.com',
							active: true,
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								application: {
									name: 'test-oauth-app',
									redirectUri: 'https://testuri.com',
									active: true,
									clientId: 'bN9D5TjY8Cv8GqWfE',
									clientSecret: 'l3HAl0lSr2VaTYZVED6EabyhNzovS8Je2JYmbjNT-V1',
									_createdAt: '2024-01-17T13:30:41.521Z',
									_updatedAt: '2024-01-17T13:30:41.521Z',
									_createdBy: {
										_id: 'JFTcMhEAFbNPfnp49',
										username: 'math.bar',
									},
									_id: '65a7d68142a7e12453052d56',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'active' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: "must have required property 'redirectUri' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isOauthAppsAddParams,
			permissionsRequired: ['manage-oauth-apps'],
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<{ application: IOAuthApps }>({
					type: 'object',
					properties: {
						application: { $ref: '#/components/schemas/IOAuthApps' },
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['application', 'success'],
					additionalProperties: false,
				}),
			},
		},

		async function action() {
			const application = await addOAuthApp(this.bodyParams, this.userId);

			return API.v1.success({ application });
		},
	)
	.post(
		'oauth-apps.update',
		{
			summary: 'Update OAuth App',
			tags: ['OAuth Apps'],
			description: 'Update an existing app. Permission required: `manage-oauth-apps`',
			examples: {
				body: {
					'Example 1': {
						value: {
							name: 'test-oauth-app',
							redirectUri: 'https://testuri.com',
							active: true,
						},
					},
				},
				response: {
					200: {
						'Example 1': {
							value: {
								_id: '65a7d77142a7e12453052d59',
								name: 'test-oauth-app2',
								redirectUri: 'https://testuri2.com',
								active: false,
								clientId: 'fxHAgLRjP3RswMe67',
								clientSecret: 'QwIAYE1_8M02p-Js8SHZyTPg7HpJm-1ZtbjuSp8bXpP',
								_createdAt: '2024-01-17T13:34:41.445Z',
								_updatedAt: '2024-01-17T13:37:16.966Z',
								_createdBy: {
									_id: 'JFTcMhEAFbNPfnp49',
									username: 'math.bar',
								},
								_updatedBy: {
									_id: 'JFTcMhEAFbNPfnp49',
									username: 'math.bar',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: "must have required property 'active' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 3': {
							value: {
								success: false,
								error: "must have required property 'redirectUri' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 4': {
							value: {
								success: false,
								error: "must have required property 'appId' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
				},
			},
			authRequired: true,
			body: isUpdateOAuthAppParams,
			permissionsRequired: ['manage-oauth-apps'],
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<IOAuthApps | null>({
					allOf: [
						{ anyOf: [{ $ref: '#/components/schemas/IOAuthApps' }, { type: 'null' }] },
						{
							type: 'object',
							properties: {
								success: { type: 'boolean', enum: [true] },
							},
							required: ['success'],
						},
					],
				}),
			},
		},
		async function action() {
			const { appId } = this.bodyParams;

			const result = await updateOAuthApp(this.userId, appId, this.bodyParams);

			return API.v1.success(result);
		},
	)
	.get(
		'oauth-apps.get',
		{
			summary: 'Get OAuth App',
			tags: ['OAuth Apps'],
			description: `Retrieves an OAuth app by ID or client ID.

Permission required: \`manage-oauth-apps\`. The endpoint can be accessed even without this permission, but sensitive information (such as client secrets) will be filtered out.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.4.0            | Added       |`,
			examples: {
				query: {
					clientId: 'nkn8jk67b8b99b78',
				},
				response: {
					200: {
						'Example 1': {
							value: {
								oauthApp: {
									_id: 'zapier',
									name: 'Zapier',
									active: true,
									clientId: 'zapier',
									clientSecret: 'RTK6TlndaCIolhQhZ7_KHIGOKj41RnlaOq_o-7JKwLr',
									redirectUri: 'https://zapier.com/dashboard/auth/oauth/return/RocketChatDevAPI/',
									_createdAt: '2019-10-17T22:55:32.787Z',
									_createdBy: {
										_id: 'system',
										username: 'system',
									},
									_updatedAt: '2019-10-17T22:55:32.787Z',
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: `must have required property '_id'
 must have required property 'clientId'
 must have required property 'appId'
 must match exactly one schema in oneOf [error-invalid-params]`,
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'OAuth app not found.',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				clientId: 'The client ID. This value is required if `_id` is not used.',
				_id: 'The app ID. This value is required if `clientId` is not used.',
			},
			authRequired: true,
			query: isOauthAppsGetParams,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{ oauthApp: IOAuthApps }>({
					type: 'object',
					properties: {
						oauthApp: { anyOf: [{ $ref: '#/components/schemas/IOAuthApps' }, { type: 'null' }] },
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['oauthApp', 'success'],
					additionalProperties: false,
				}),
			},
		},

		async function action() {
			const isOAuthAppsManager = await hasPermissionAsync(this.user, 'manage-oauth-apps');

			const oauthApp = await OAuthApps.findOneAuthAppByIdOrClientId(
				this.queryParams,
				!isOAuthAppsManager ? { projection: { clientSecret: 0 } } : {},
			);

			if (!oauthApp) {
				return API.v1.failure('OAuth app not found.');
			}

			return API.v1.success({
				oauthApp,
			});
		},
	);

export type OauthAppsEndpoints = ExtractRoutesFromAPI<typeof oauthAppsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends OauthAppsEndpoints {}
}
