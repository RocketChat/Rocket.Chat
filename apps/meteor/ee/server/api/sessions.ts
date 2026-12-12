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
	validateInternalErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { API } from '../../../server/api/api';
import { getPaginationItems } from '../../../server/api/lib/getPaginationItems';
import { SystemLogger } from '../../../server/lib/logger/system';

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

async function disconnectSession(userId: string, sessionId: string) {
	try {
		await api.broadcastOrThrow('user.forceLogout', userId, sessionId);
	} catch (err) {
		SystemLogger.error({ msg: 'Failed to send event user.forceLogout', err });
		return API.v1.internalError('Login token revoked, but the request to disconnect the live session failed.');
	}

	return API.v1.success({ sessionId });
}

API.v1.post(
	'sessions/logout.me',
	{
		authRequired: true,
		body: isSessionsProps,
		license: ['device-management'],
		response: {
			200: sessionLogoutResponseSchema,
			401: validateUnauthorizedErrorResponse,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
			500: validateInternalErrorResponse,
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

		return disconnectSession(sessionObj.userId, sessionId);
	},
);

API.v1.get(
	'sessions/list.all',
	{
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
			500: validateInternalErrorResponse,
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

		return disconnectSession(sessionObj.userId, sessionId);
	},
);
