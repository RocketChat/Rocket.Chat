import { api } from '@rocket.chat/core-services';
import type { IUser, ISession, DeviceManagementSession, DeviceManagementPopulatedSession } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import { Users, Sessions } from '@rocket.chat/models';
import type { PaginatedResult, PaginatedRequest } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { API } from '../../../server/api/api';
import { getPaginationItems } from '../../../server/api/lib/getPaginationItems';

type SessionsProps = {
	sessionId: string;
};

const isSessionsProps = ajv.compile<SessionsProps>({
	type: 'object',
	properties: {
		sessionId: {
			type: 'string',
		},
	},
	required: ['sessionId'],
	additionalProperties: false,
});

type SessionsPaginateProps = PaginatedRequest<{
	filter?: string;
}>;

const isSessionsPaginateProps = ajvQuery.compile<SessionsPaginateProps>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		filter: {
			type: 'string',
		},
		sort: {
			type: 'string',
		},
	},
	required: [],
	additionalProperties: false,
});

const validateSortKeys = (sortKeys: string[]): boolean => {
	const validSortKeys = ['loginAt', 'device.name', 'device.os.name', 'device.os.version', '_user.name', '_user.username'];

	return sortKeys.every((s) => validSortKeys.includes(s));
};

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/sessions/list': {
			GET: (params: SessionsPaginateProps) => PaginatedResult<{ sessions: Array<DeviceManagementSession> }>;
		};
		'/v1/sessions/info': {
			GET: (params: SessionsProps) => DeviceManagementSession;
		};
		'/v1/sessions/logout.me': {
			POST: (params: SessionsProps) => Pick<ISession, 'sessionId'>;
		};
		'/v1/sessions/list.all': {
			GET: (params: SessionsPaginateProps) => PaginatedResult<{ sessions: Array<DeviceManagementPopulatedSession> }>;
		};
		'/v1/sessions/info.admin': {
			GET: (params: SessionsProps) => DeviceManagementPopulatedSession;
		};
		'/v1/sessions/logout': {
			POST: (params: SessionsProps) => Pick<ISession, 'sessionId'>;
		};
	}
}

const sessionsListResponseSchema = ajv.compile<PaginatedResult<{ sessions: DeviceManagementSession[] }>>({
	type: 'object',
	properties: {
		sessions: { type: 'array', items: { $ref: '#/components/schemas/DeviceManagementSession' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['sessions', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const sessionsListAllResponseSchema = ajv.compile<PaginatedResult<{ sessions: DeviceManagementPopulatedSession[] }>>({
	type: 'object',
	properties: {
		sessions: { type: 'array', items: { $ref: '#/components/schemas/DeviceManagementPopulatedSession' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['sessions', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const sessionInfoResponseSchema = ajv.compile<DeviceManagementSession>({
	allOf: [
		{ $ref: '#/components/schemas/DeviceManagementSession' },
		{
			type: 'object',
			properties: {
				success: { type: 'boolean', enum: [true] },
			},
			required: ['success'],
		},
	],
});

const sessionInfoAdminResponseSchema = ajv.compile<DeviceManagementPopulatedSession>({
	allOf: [
		{ $ref: '#/components/schemas/DeviceManagementPopulatedSession' },
		{
			type: 'object',
			properties: {
				success: { type: 'boolean', enum: [true] },
			},
			required: ['success'],
		},
	],
});

const sessionLogoutResponseSchema = ajv.compile<Pick<ISession, 'sessionId'>>({
	type: 'object',
	properties: {
		sessionId: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['sessionId', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'sessions/list',
	{
		summary: 'Get Current User Sessions',
		tags: ['Device Management'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieves all sessions of the authenticated user making the request.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|5.0.0            | Added       |`,
		examples: {
			query: {
				filter: 'windows',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							sessions: [
								{
									sessionId: 'QoYYFw2t9oKks2niG',
									userId: 'rbAXPnMktTFbNpwtJ',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-23T16:33:45.202Z',
									_id: 'QoYYFw2t9oKks2niG',
									current: false,
								},
								{
									sessionId: 'WJ2giBwm4B9mcojFi',
									userId: 'rbAXPnMktTFbNpwtJ',
									device: {
										type: 'mobile',
										name: 'Chrome',
										longVersion: '112.0.0.0',
										os: {
											name: 'Android',
											version: '10',
										},
										version: '112.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-23T12:43:52.023Z',
									_id: 'WJ2giBwm4B9mcojFi',
									current: false,
								},
							],
							total: 2,
							count: 50,
							offset: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			filter: 'Filter sessions list using regex.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isSessionsPaginateProps,
		license: ['device-management'],
		response: {
			200: sessionsListResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('device-management')) {
			return API.v1.forbidden();
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort = { loginAt: -1 } } = await this.parseJsonQuery();
		const search = escapeRegExp(this.queryParams?.filter || '');

		if (!validateSortKeys(Object.keys(sort))) {
			return API.v1.failure('error-invalid-sort-keys');
		}

		const sessions = await Sessions.aggregateSessionsByUserId({
			uid: this.userId,
			search,
			sort,
			offset,
			count,
			currentLoginToken: this.token,
		});
		return API.v1.success(sessions);
	},
);

API.v1.get(
	'sessions/info',
	{
		summary: 'Get Current User Session Information',
		tags: ['Device Management'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve session information for sessions owned by the authenticated user. This endpoint provides detailed information about the user's sessions on the workspace. It does not grant access to the session information of other users on the workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|5.0.0            | Added       |`,
		examples: {
			query: {
				sessionId: 'windows',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							_id: '646ceae9a8c3a3ba32d0e897',
							type: 'session',
							sessionId: 'QoYYFw2t9oKks2niG',
							instanceId: 'f0313fa9-ebe6-4a84-8580-3104f6a09988',
							loginToken: 'orklPYtfnjnG6mG7OMuLbOBDzs8I9myfcLl2yzv7WoU=',
							ip: '172.20.0.2',
							host: 'localhost:3000',
							device: {
								type: 'browser',
								name: 'Chrome',
								longVersion: '113.0.0.0',
								os: {
									name: 'Windows',
									version: '10',
								},
								version: '113.0.0',
							},
							userId: 'rbAXPnMktTFbNpwtJ',
							roles: ['user', 'admin', 'livechat-agent', 'livechat-manager'],
							mostImportantRole: 'admin',
							loginAt: '2023-05-23T16:33:45.202Z',
							day: 23,
							month: 5,
							year: 2023,
							searchTerm: 'ChromebrowserWindowsQoYYFw2t9oKks2niGrbAXPnMktTFbNpwtJ',
							createdAt: '2023-05-23T16:33:45.203Z',
							_updatedAt: '2023-05-23T17:56:31.599Z',
							closedAt: '2023-05-23T17:56:31.599Z',
							lastActivityAt: '2023-05-23T17:56:31.599Z',
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'sessionId'",
						},
					},
					'Session not found': {
						value: {
							success: false,
							error: 'Session not found',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			sessionId: 'The session ID.',
		},
		authRequired: true,
		query: isSessionsProps,
		license: ['device-management'],
		response: {
			200: sessionInfoResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('device-management')) {
			return API.v1.forbidden();
		}

		const { sessionId } = this.queryParams;
		const sessions = await Sessions.findOneBySessionIdAndUserId(sessionId, this.userId);
		if (!sessions) {
			return API.v1.notFound('Session not found');
		}
		// Project to DeviceManagementSession explicitly — the raw ISession carries loginToken, which must not leak.
		return API.v1.success({
			_id: sessions._id,
			sessionId: sessions.sessionId,
			device: sessions.device,
			host: sessions.host,
			ip: sessions.ip,
			loginAt: sessions.loginAt,
			logoutAt: sessions.logoutAt,
			userId: sessions.userId,
		});
	},
);

API.v1.post(
	'sessions/logout.me',
	{
		summary: 'Logout Current User Session',
		tags: ['Device Management'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

This endpoint allows an authenticated user to log out of any of their sessions on the workspace. It is designed specifically for the user to terminate their sessions and cannot be used to log out sessions belonging to other users on the workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|5.0.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						sessionId: 'WJ2giBwm4B9mcojFi',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							sessionId: 'WJ2giBwm4B9mcojFi',
							success: true,
						},
					},
				},
				400: {
					'Session not found': {
						value: {
							success: false,
							error: 'Session not found',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isSessionsProps,
		license: ['device-management'],
		response: {
			200: sessionLogoutResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('device-management')) {
			return API.v1.forbidden();
		}

		const { sessionId } = this.bodyParams;
		const sessionObj = await Sessions.findOneBySessionIdAndUserId(sessionId, this.userId);

		if (!sessionObj?.loginToken) {
			return API.v1.notFound('Session not found');
		}

		await Promise.all([
			Users.unsetOneLoginToken(this.userId, sessionObj.loginToken),
			Sessions.logoutByloginTokenAndUserId({ loginToken: sessionObj.loginToken, userId: this.userId }),
		]);

		await api.broadcast('user.forceLogout', sessionObj.userId, sessionId);

		return API.v1.success({ sessionId });
	},
);

API.v1.get(
	'sessions/list.all',
	{
		summary: 'Get All User Sessions',
		tags: ['Device Management'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve the sessions of all users on the workspace. This endpoint requires 2FA.
Permission required: \`view-device-management\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|5.0.0         | Added       |`,
		examples: {
			query: {
				filter: 'windows',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							sessions: [
								{
									sessionId: 'o94SveQp6fyPsoiNC',
									userId: '2tTEqR7ZNMJ4HGGNa',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-24T00:25:54.234Z',
									_user: {
										username: 'testroxie',
										name: 'Test',
									},
									_id: 'o94SveQp6fyPsoiNC',
								},
								{
									sessionId: 'BdSrCZXNKCbRi8Eqn',
									userId: 'rbAXPnMktTFbNpwtJ',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-24T00:25:52.246Z',
									_user: {
										username: 'test.test',
										name: 'test test',
									},
									_id: 'BdSrCZXNKCbRi8Eqn',
								},
								{
									sessionId: 'tTouumJMrHMjnedWf',
									userId: 'GonjPyg3gB3Z9ur9s',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-23T19:14:29.865Z',
									_user: {
										name: 'test',
										username: 'test.test',
									},
									_id: 'tTouumJMrHMjnedWf',
								},
								{
									sessionId: '7ykYEK3KWnk4EeA7s',
									userId: '2tTEqR7ZNMJ4HGGNa',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-23T19:14:28.717Z',
									_user: {
										username: 'testroxie',
										name: 'Test',
									},
									_id: '7ykYEK3KWnk4EeA7s',
								},
								{
									sessionId: 'jfD6mnHnrEJdPq9MF',
									userId: 'stjxrXYBWy3EcDugH',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-23T15:21:57.188Z',
									_user: {
										username: 'rocket.agent',
										name: 'Rocket Agent',
									},
									_id: 'jfD6mnHnrEJdPq9MF',
								},
								{
									sessionId: '2jQnfG74X3EZYL9tj',
									userId: 'rYhzFRd2QZjNwAAXX',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.20.0.2',
									loginAt: '2023-05-23T15:19:48.723Z',
									_user: {
										name: 'Rodriq',
										username: 'rodriq',
									},
									_id: '2jQnfG74X3EZYL9tj',
								},
								{
									sessionId: 'fsfE772s78AmPxGKk',
									userId: 'uZ5JvvioeHK8Coyqe',
									device: {
										type: 'browser',
										name: 'Firefox',
										longVersion: '112.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '112.0',
									},
									host: 'localhost:3000',
									ip: '172.18.0.4',
									loginAt: '2023-05-16T20:50:33.608Z',
									_user: {
										username: 'user-0',
									},
									_id: 'fsfE772s78AmPxGKk',
								},
								{
									sessionId: 'W4y9xkjyqFvbjENco',
									userId: 'b66oZ8i9pkeSko33v',
									device: {
										type: 'browser',
										name: 'Chrome',
										longVersion: '113.0.0.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '113.0.0',
									},
									host: 'localhost:3000',
									ip: '172.18.0.4',
									loginAt: '2023-05-16T12:46:09.469Z',
									_user: {
										username: 'guester',
										name: 'Guester',
									},
									_id: 'W4y9xkjyqFvbjENco',
								},
								{
									sessionId: '94yTWFkADGBvE9t7P',
									userId: 'aspKK7FHe7iQgzexX',
									device: {
										type: 'browser',
										name: 'Firefox',
										longVersion: '112.0',
										os: {
											name: 'Windows',
											version: '10',
										},
										version: '112.0',
									},
									host: 'localhost:3000',
									ip: '172.18.0.4',
									loginAt: '2023-05-11T18:47:13.865Z',
									_user: {
										username: 'user-00',
										name: 'User 00',
									},
									_id: '94yTWFkADGBvE9t7P',
								},
							],
							total: 13,
							count: 50,
							offset: 0,
							success: true,
						},
					},
				},
				400: {
					'TOTP Error': {
						value: {
							success: false,
							error: 'TOTP Required [totp-required]',
							errorType: 'totp-required',
							details: {
								method: 'password',
								codeGenerated: false,
								availableMethods: [],
							},
						},
					},
				},
			},
		},
		parameterDescriptions: {
			filter: 'Filter sessions list using regex.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		twoFactorRequired: true,
		query: isSessionsPaginateProps,
		permissionsRequired: ['view-device-management'],
		license: ['device-management'],
		response: {
			200: sessionsListAllResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('device-management')) {
			return API.v1.forbidden();
		}

		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort = { loginAt: -1 } } = await this.parseJsonQuery();
		const filter = escapeRegExp(this.queryParams?.filter || '');

		if (!validateSortKeys(Object.keys(sort))) {
			return API.v1.failure('error-invalid-sort-keys');
		}

		const search: string[] = [];

		if (filter) {
			search.push(filter);

			search.push(
				...(await Users.findActiveByUsernameOrNameRegexWithExceptionsAndConditions<Pick<IUser, '_id'>>(
					{ $regex: filter, $options: 'i' },
					[],
					{},
					{ projection: { _id: 1 }, limit: 5 },
				)
					.map((el) => el._id)
					.toArray()),
			);
		}

		const sessions = await Sessions.aggregateSessionsAndPopulate({ search: search.join('|'), sort, offset, count });
		return API.v1.success(sessions);
	},
);

API.v1.get(
	'sessions/info.admin',
	{
		summary: 'Get Session Information',
		tags: ['Device Management'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Retrieve session information for any session on the workspace, regardless of the session owner. This endpoint allows authorized users to access session details across the workspace and requires 2FA.
Permission required: \`view-device-management\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|5.0.0         | Added       |`,
		examples: {
			query: {
				sessionId: 'windows',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							sessionId: 'uBNL9dTjJ4s6Pjp4K',
							userId: 'rYhzFRd2QZjNwAAXX',
							device: {
								type: 'browser',
								name: 'Chrome',
								longVersion: '113.0.0.0',
								os: {
									name: 'Windows',
									version: '10',
								},
								version: '113.0.0',
							},
							host: 'localhost:3000',
							ip: '172.20.0.2',
							loginAt: '2023-05-24T05:08:42.806Z',
							_user: {
								name: 'Rod',
								username: 'Rod',
							},
							_id: 'uBNL9dTjJ4s6Pjp4K',
							success: true,
						},
					},
				},
				400: {
					'Missing Parameter': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'sessionId'",
						},
					},
					'Session not found': {
						value: {
							success: false,
							error: 'Session not found',
						},
					},
					'TOTP Error': {
						value: {
							success: false,
							error: 'TOTP Required [totp-required]',
							errorType: 'totp-required',
							details: {
								method: 'password',
								codeGenerated: false,
								availableMethods: [],
							},
						},
					},
				},
			},
		},
		parameterDescriptions: {
			sessionId: 'The session ID.',
		},
		authRequired: true,
		twoFactorRequired: true,
		query: isSessionsProps,
		permissionsRequired: ['view-device-management'],
		license: ['device-management'],
		response: {
			200: sessionInfoAdminResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('device-management')) {
			return API.v1.forbidden();
		}

		const sessionId = this.queryParams?.sessionId;
		const { sessions } = await Sessions.aggregateSessionsAndPopulate({ search: sessionId, count: 1 });
		if (!sessions?.length) {
			return API.v1.notFound('Session not found');
		}
		return API.v1.success(sessions[0]);
	},
);

API.v1.post(
	'sessions/logout',
	{
		summary: 'Logout Session',
		tags: ['Device Management'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

This endpoint allows an authorized user to log out other user's session on the workspace and requires 2FA. It provides the capability to terminate sessions of other users, ensuring workspace security and management.

Permission required: \`logout-device-management\`

### Changelog
| Version      | Description |
| ------------ | ------------|
|5.0.0         | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							sessionId: 'tTouumJMrHMjnedWf',
							success: true,
						},
					},
				},
				400: {
					'TOTP Error': {
						value: {
							success: false,
							error: 'TOTP Required [totp-required]',
							errorType: 'totp-required',
							details: {
								method: 'password',
								codeGenerated: false,
								availableMethods: [],
							},
						},
					},
				},
			},
		},
		authRequired: true,
		twoFactorRequired: true,
		body: isSessionsProps,
		permissionsRequired: ['logout-device-management'],
		license: ['device-management'],
		response: {
			200: sessionLogoutResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('device-management')) {
			return API.v1.forbidden();
		}

		const { sessionId } = this.bodyParams;
		const sessionObj = await Sessions.findOneBySessionId(sessionId);

		if (!sessionObj?.loginToken) {
			return API.v1.notFound('Session not found');
		}

		await Promise.all([
			Users.unsetOneLoginToken(sessionObj.userId, sessionObj.loginToken),
			Sessions.logoutByloginTokenAndUserId({ loginToken: sessionObj.loginToken, userId: sessionObj.userId, logoutBy: this.userId }),
		]);

		await api.broadcast('user.forceLogout', sessionObj.userId, sessionId);

		return API.v1.success({ sessionId });
	},
);
