import { hashLoginToken } from '@rocket.chat/account-utils';
import { isClientSafeError, ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import type { Router } from '@rocket.chat/http-router';
import { License } from '@rocket.chat/license';
import { Logger } from '@rocket.chat/logger';
import { Sessions, Users } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { JoinPathPattern, Method, AuthLoginResponse, LoginRequest } from '@rocket.chat/rest-typings';
import { wrapExceptions } from '@rocket.chat/tools';
import type { ValidateFunction } from 'ajv';
import { Accounts } from 'meteor/accounts-base';
import { DDP } from 'meteor/ddp';
import { DDPCommon } from 'meteor/ddp-common';
import { Meteor } from 'meteor/meteor';
import type { RateLimiterOptionsToCheck } from 'meteor/rate-limit';
import { RateLimiter } from 'meteor/rate-limit';
import _ from 'underscore';

import { canBypassRateLimit, checkPermissions, parseDeprecation } from './api.helpers';
import type {
	FailureResult,
	ForbiddenResult,
	InnerAction,
	InternalError,
	NotFoundResult,
	Operations,
	Options,
	RateLimiterOptions,
	SuccessResult,
	TypedThis,
	TypedAction,
	TypedOptions,
	UnauthorizedResult,
	RedirectStatusCodes,
	RedirectResult,
	UnavailableResult,
	GenericRouteExecutionContext,
	TooManyRequestsResult,
	SuccessStatusCodes,
} from './definition';
import { getUserInfo } from './lib/getUserInfo';
import { parseJsonQuery } from './lib/parseJsonQuery';
import type { APIActionContext } from './router';
import { RocketChatAPIRouter } from './router';
import { isObject } from '../../lib/utils/isObject';
import { checkCodeForUser } from '../lib/2fa/code';
import { getNestedProp } from '../lib/getNestedProp';
import { notifyOnUserChangeAsync } from '../lib/notifyListener';
import { shouldBreakInVersion } from '../lib/shouldBreakInVersion';
import { authenticationMiddlewareForHono } from './v1/middlewares/authenticationHono';
import { permissionsMiddleware } from './v1/middlewares/permissions';
import { license } from '../../ee/server/api/v1/middlewares/license';
import { licenseRequired } from '../../ee/server/api/v1/middlewares/licenseRequired';
import { createMeteorInvocation } from '../lib/utils/createMeteorInvocation';
import { getDefaultUserFields } from '../lib/utils/functions/getDefaultUserFields';
import { settings } from '../settings';

const authErrors = { 400: validateBadRequestErrorResponse, 429: validateInternalErrorResponse };
const loginBody = ajv.compile<LoginRequest>({ type: 'object' });
const loginResponse = ajv.compile<AuthLoginResponse>({
	type: 'object',
	properties: {
		success: { const: true },
		status: { const: 'success' },
		data: {
			type: 'object',
			properties: { userId: { type: 'string' }, authToken: { type: 'string' }, me: { type: 'object' } },
			required: ['userId', 'authToken', 'me'],
			additionalProperties: false,
		},
	},
	required: ['success', 'status', 'data'],
	additionalProperties: false,
});
const loginUnauthorized = ajv.compile<{ success: false; error: string | number }>({
	type: 'object',
	properties: {
		success: { const: false },
		status: { const: 'error' },
		error: { type: ['string', 'number'] },
		message: { type: 'string' },
		details: {},
	},
	required: ['success', 'error'],
	additionalProperties: false,
});
const logoutResponse = ajv.compile<void>({});
const logoutOptions = {
	authRequired: true as const,
	responseContentType: { 200: null },
	responseDescriptions: { 200: 'Session invalidated; no response body.' },
	response: { 200: logoutResponse, 401: validateUnauthorizedErrorResponse, ...authErrors },
};

const logger = new Logger('API');

// error codes that mean the caller was refused, answered with 403
export const refusalErrorCodes = new Set([
	'unauthorized',
	'error-unauthorized',
	'not-authorized',
	'not_authorized',
	'error-not-authorized',
	'error-not-allowed',
	'not-allowed',
	'no-permission',
	'error-not-authorized-federation',
	'forbidden',
	'error-forbidden',
]);

// We have some breaking changes planned to the API.
// To avoid conflicts or missing something during the period we are adopting a 'feature flag approach'
// TODO: MAJOR check if this is still needed
export const applyBreakingChanges = shouldBreakInVersion('9.0.0');
type MinimalRoute = {
	method: 'GET' | 'POST' | 'PUT' | 'DELETE';
	path: string;
} & TypedOptions;

export type Prettify<T> = {
	[K in keyof T]: T[K];
} & unknown;

type ExtractValidation<T> = T extends ValidateFunction<infer TSchema> ? TSchema : never;

type UnionToIntersection<U> = (U extends any ? (x: U) => any : never) extends (x: infer I) => any ? I : never;

export type ExtractRoutesFromAPI<T> = Prettify<
	UnionToIntersection<
		T extends APIClass<any, infer TOperations> ? (TOperations extends MinimalRoute ? Prettify<ConvertToRoute<TOperations>> : never) : never
	>
>;

type ConvertToRoute<TRoute extends MinimalRoute> = {
	[K in TRoute['path']]: {
		[K2 in Extract<TRoute, { path: K }>['method']]: K2 extends 'GET' | 'DELETE'
			? (
					...args: [ExtractValidation<Extract<TRoute, { path: K; method: K2 }>['query']>] extends [never]
						? [params?: never]
						: [params: ExtractValidation<Extract<TRoute, { path: K; method: K2 }>['query']>]
				) => 200 extends keyof TRoute['response'] ? ExtractValidation<Extract<TRoute, { path: K; method: K2 }>['response'][200]> : void
			: K2 extends 'POST' | 'PUT'
				? (
						...args: [ExtractValidation<Extract<TRoute, { path: K; method: K2 }>['body']>] extends [never]
							? [params?: never]
							: [params: ExtractValidation<Extract<TRoute, { path: K; method: K2 }>['body']>]
					) => ExtractValidation<
						200 extends keyof Extract<TRoute, { path: K; method: K2 }>['response']
							? Extract<TRoute, { path: K; method: K2 }>['response'][200]
							: 201 extends keyof Extract<TRoute, { path: K; method: K2 }>['response']
								? Extract<TRoute, { path: K; method: K2 }>['response'][201]
								: never
					>
				: never;
	};
};

interface IAPIProperties {
	useDefaultAuth: boolean;
	prettyJson: boolean;
	version?: string;
	enableCors?: boolean;
	apiPath?: string;
}

interface IAPIDefaultFieldsToExclude {
	avatarOrigin: number;
	emails: number;
	phones: number;
	statusConnection: number;
	createdAt: number;
	lastLogin: number;
	services: number;
	requirePasswordChange: number;
	requirePasswordChangeReason: number;
	roles: number;
	statusDefault: number;
	_updatedAt: number;
	settings: number;
	inviteToken: number;
	statusVisibilityDeniedByAdmin: number;
	presenceDisabledByAdmin: number;
}

export const defaultRateLimiterOptions: RateLimiterOptions = {
	numRequestsAllowed: settings.get<number>('API_Enable_Rate_Limiter_Limit_Calls_Default'),
	intervalTimeInMS: settings.get<number>('API_Enable_Rate_Limiter_Limit_Time_Default'),
};
const rateLimiterDictionary: Record<
	string,
	{
		rateLimiter: RateLimiter;
		options: RateLimiterOptions;
	}
> = {};

export const generateConnection = (
	ipAddress: string,
	httpHeaders: Record<string, any>,
): {
	id: string;
	close: () => void;
	clientAddress: string;
	httpHeaders: Record<string, any>;
} => ({
	id: Random.id(),
	// oxlint-disable-next-line @typescript-eslint/no-empty-function
	close() {},
	httpHeaders,
	clientAddress: ipAddress,
});

export class APIClass<TBasePath extends string = '', TOperations extends Record<string, unknown> = Record<string, never>> {
	protected apiPath?: string;

	readonly version?: string;

	private _routes: { path: string; options: Options; endpoints: Record<string, string> }[] = [];

	public authMethods: ((routeContext: APIActionContext) => Promise<IUser | undefined>)[];

	protected helperMethods: Map<string, () => any> = new Map();

	public defaultFieldsToExclude: {
		joinCode: number;
		members: number;
		importIds: number;
		e2e: number;
	};

	public defaultLimitedUserFieldsToExclude: IAPIDefaultFieldsToExclude;

	public limitedUserFieldsToExclude: IAPIDefaultFieldsToExclude;

	public limitedUserFieldsToExcludeIfIsPrivilegedUser: {
		'services': number;
		'inviteToken': number;
		'statusVisibilityDeniedByAdmin': number;
		'settings.preferences.statusVisibilityDenied': number;
	};

	readonly router: Router<any, any, any>;

	constructor({ useDefaultAuth, ...properties }: IAPIProperties) {
		this.version = properties.version;

		this.apiPath = [properties.apiPath, properties.version].filter(Boolean).join('/').replaceAll('//', '/');
		this.authMethods = [];
		this.defaultFieldsToExclude = {
			joinCode: 0,
			members: 0,
			importIds: 0,
			e2e: 0,
		};
		this.defaultLimitedUserFieldsToExclude = {
			avatarOrigin: 0,
			emails: 0,
			phones: 0,
			statusConnection: 0,
			createdAt: 0,
			lastLogin: 0,
			services: 0,
			requirePasswordChange: 0,
			requirePasswordChangeReason: 0,
			roles: 0,
			statusDefault: 0,
			_updatedAt: 0,
			settings: 0,
			inviteToken: 0,
			statusVisibilityDeniedByAdmin: 0,
			presenceDisabledByAdmin: 0,
		};
		this.limitedUserFieldsToExclude = this.defaultLimitedUserFieldsToExclude;
		this.limitedUserFieldsToExcludeIfIsPrivilegedUser = {
			'services': 0,
			'inviteToken': 0,
			'statusVisibilityDeniedByAdmin': 0,
			'settings.preferences.statusVisibilityDenied': 0,
		};
		this.router = new RocketChatAPIRouter(`/${this.apiPath}`.replace(/\/$/, '').replaceAll('//', '/'));

		if (useDefaultAuth) {
			this._initAuth();
		}
	}

	public setLimitedCustomFields(customFields: string[]): void {
		const nonPublicFieds = customFields.reduce(
			(acc, customField) => {
				acc[`customFields.${customField}`] = 0;
				return acc;
			},
			{} as Record<string, any>,
		);
		this.limitedUserFieldsToExclude = {
			...this.defaultLimitedUserFieldsToExclude,
			...nonPublicFieds,
		};
	}

	async parseJsonQuery(routeContext: GenericRouteExecutionContext) {
		return parseJsonQuery(routeContext);
	}

	public addAuthMethod(func: (routeContext: APIActionContext) => Promise<IUser | undefined>): void {
		this.authMethods.push(func);
	}

	protected shouldAddRateLimitToRoute(options: { rateLimiterOptions?: RateLimiterOptions | boolean }): boolean {
		const { rateLimiterOptions } = options;
		return (
			(typeof rateLimiterOptions === 'object' || rateLimiterOptions === undefined) &&
			Boolean(this.version) &&
			!process.env.TEST_MODE &&
			Boolean(defaultRateLimiterOptions.numRequestsAllowed && defaultRateLimiterOptions.intervalTimeInMS)
		);
	}

	public success(): SuccessResult<void>;

	public success<T>(result: T, statusCode?: SuccessStatusCodes): SuccessResult<T>;

	public success<T>(result: T = {} as T, statusCode: SuccessStatusCodes = 200): SuccessResult<T> {
		if (isObject(result)) {
			(result as Record<string, any>).success = true;
		}

		const finalResult = {
			statusCode,
			body: result,
		} as SuccessResult<T>;

		return finalResult;
	}

	public redirect<T, C extends RedirectStatusCodes>(code: C, result: T): RedirectResult<T, C> {
		return {
			statusCode: code,
			body: result,
		};
	}

	public failure(): FailureResult<string>;

	public failure<T>(result?: T): FailureResult<T>;

	public failure<T, TErrorType extends string, TStack extends string, TErrorDetails>(
		result?: T,
		errorType?: TErrorType,
		stack?: TStack,
		error?: { details: TErrorDetails },
	): FailureResult<T, TErrorType, TStack, TErrorDetails>;

	public failure<T, TErrorType extends string, TStack extends string, TErrorDetails>(
		result?: T,
		errorType?: TErrorType,
		stack?: TStack,
		error?: { details: TErrorDetails },
	): FailureResult<T> {
		const response: {
			statusCode: 400;
			body: any & { message?: string; errorType?: string; stack?: string; success?: boolean; details?: Record<string, any> | string };
		} = { statusCode: 400, body: result };

		if (isObject(result)) {
			response.body.success = false;
		} else {
			response.body = {
				success: false,
				error: result,
				stack,
			};

			if (errorType) {
				response.body.errorType = errorType;
			}

			if (error && typeof error === 'object' && 'details' in error && error?.details) {
				try {
					response.body.details = JSON.parse(error.details as unknown as string);
				} catch (e) {
					response.body.details = error.details;
				}
			}
		}

		return response;
	}

	public notFound(msg?: string): NotFoundResult {
		return {
			statusCode: 404,
			body: {
				success: false,
				error: msg || 'Resource not found',
			},
		};
	}

	public internalError(): InternalError<never>;

	public internalError<T>(msg: T): InternalError<T>;

	public internalError<T>(msg?: T): InternalError<T> {
		return {
			statusCode: 500,
			body: {
				success: false,
				error: msg || 'Internal server error',
			},
		};
	}

	public unavailable<T>(msg?: T): UnavailableResult<T> {
		return {
			statusCode: 503,
			body: {
				success: false,
				error: msg || 'Service Unavailable',
			},
		};
	}

	public unauthorized(): UnauthorizedResult<string>;

	public unauthorized<T>(msg: T): UnauthorizedResult<T>;

	public unauthorized<T>(msg?: T): UnauthorizedResult<T> {
		return {
			statusCode: 401,
			body: {
				success: false,
				error: msg || 'unauthorized',
			},
		};
	}

	public forbidden(message = 'You are not allowed to do this'): ForbiddenResult {
		return {
			statusCode: 403,
			body: {
				success: false,
				error: message,
				errorType: 'error-forbidden',
			},
		};
	}

	public tooManyRequests<T>(msg?: T): TooManyRequestsResult<T> {
		return {
			statusCode: 429,
			body: {
				success: false,
				error: msg || 'Too many requests',
			},
		};
	}

	protected getRateLimiter(route: string): { rateLimiter: RateLimiter; options: RateLimiterOptions } {
		return rateLimiterDictionary[route];
	}

	protected async shouldVerifyRateLimit(route: string, userId?: string): Promise<boolean> {
		return (
			Object.hasOwn(rateLimiterDictionary, route) &&
			settings.get<boolean>('API_Enable_Rate_Limiter') === true &&
			(process.env.NODE_ENV !== 'development' || settings.get<boolean>('API_Enable_Rate_Limiter_Dev') === true) &&
			!(userId && (await canBypassRateLimit(userId, rateLimiterDictionary[route].options.bypassPermissions)))
		);
	}

	protected async enforceRateLimit(
		objectForRateLimitMatch: RateLimiterOptionsToCheck,
		_: any,
		response: Response,
		userId?: string,
	): Promise<void> {
		if (!(await this.shouldVerifyRateLimit(objectForRateLimitMatch.route, userId))) {
			return;
		}

		rateLimiterDictionary[objectForRateLimitMatch.route].rateLimiter.increment(objectForRateLimitMatch);
		const attemptResult = await rateLimiterDictionary[objectForRateLimitMatch.route].rateLimiter.check(objectForRateLimitMatch);
		const timeToResetAttempsInSeconds = Math.ceil(attemptResult.timeToReset / 1000);
		response.headers.set(
			'X-RateLimit-Limit',
			String(rateLimiterDictionary[objectForRateLimitMatch.route].options.numRequestsAllowed ?? ''),
		);
		response.headers.set('X-RateLimit-Remaining', String(attemptResult.numInvocationsLeft));
		response.headers.set('X-RateLimit-Reset', String(new Date().getTime() + attemptResult.timeToReset));

		if (!attemptResult.allowed) {
			throw new ClientSafeError(
				'error-too-many-requests',
				`Too many requests. Please slow down. You must wait ${timeToResetAttempsInSeconds} seconds before trying this endpoint again.`,
				{
					timeToReset: attemptResult.timeToReset,
					seconds: timeToResetAttempsInSeconds,
				},
			);
		}
	}

	public registerRateLimiterForRoute({
		route,
		rateLimiterOptions = defaultRateLimiterOptions,
		methods,
	}: {
		route: string;
		rateLimiterOptions?: RateLimiterOptions;
		methods: string[];
	}): void {
		if (!this.shouldAddRateLimitToRoute({ rateLimiterOptions })) {
			return;
		}

		this.addRateLimiterRuleForRoutes({ routes: [route], rateLimiterOptions, endpoints: methods });
	}

	public enforceRateLimitForRoute({
		route,
		method,
		request,
		response,
		requestIp,
		userId,
	}: {
		route: string;
		method: string;
		request: Request;
		response: Response;
		requestIp: string;
		userId?: string;
	}): Promise<void> {
		return this.enforceRateLimit({ IPAddr: requestIp, route: this.getFullRouteName(route, method) }, request, response, userId);
	}

	public reloadRoutesToRefreshRateLimiter(): void {
		this._routes.forEach((route) => {
			if (this.shouldAddRateLimitToRoute(route.options)) {
				wrapExceptions(() =>
					this.addRateLimiterRuleForRoutes({
						routes: [route.path],
						rateLimiterOptions: route.options.rateLimiterOptions || defaultRateLimiterOptions,
						endpoints: Object.keys(route.endpoints).filter((endpoint) => endpoint !== 'options'),
					}),
				).catch((error) => {
					console.error(error.message);
				});
			}
		});
	}

	protected addRateLimiterRuleForRoutes({
		routes,
		rateLimiterOptions,
		endpoints,
	}: {
		routes: string[];
		rateLimiterOptions: RateLimiterOptions | boolean;
		endpoints: Record<string, string> | string[];
	}): void {
		if (typeof rateLimiterOptions !== 'object') {
			throw new ClientSafeError('"rateLimiterOptions" must be an object');
		}
		if (!rateLimiterOptions.numRequestsAllowed) {
			throw new ClientSafeError(`You must set "numRequestsAllowed" property in rateLimiter for REST API endpoint: ${routes.join(',')}`);
		}
		if (!rateLimiterOptions.intervalTimeInMS) {
			throw new ClientSafeError(`You must set "intervalTimeInMS" property in rateLimiter for REST API endpoint: ${routes.join(',')}`);
		}
		const addRateLimitRuleToEveryRoute = (routes: string[]) => {
			routes.forEach((route) => {
				rateLimiterDictionary[route] = {
					rateLimiter: new RateLimiter(),
					options: rateLimiterOptions,
				};
				const rateLimitRule = {
					IPAddr: (input: string) => input,
					route,
				};
				rateLimiterDictionary[route].rateLimiter.addRule(
					rateLimitRule,
					rateLimiterOptions.numRequestsAllowed as number,
					rateLimiterOptions.intervalTimeInMS as number,
				);
			});
		};
		routes.map((route) => this.namedRoutes(route, endpoints)).map(addRateLimitRuleToEveryRoute);
	}

	public async processTwoFactor({
		userId,
		request,
		options,
		connection,
	}: {
		userId: string;
		request: Request;
		options?: Options;
		connection: IMethodConnection;
	}): Promise<boolean> {
		if (options && (!('twoFactorRequired' in options) || !options.twoFactorRequired)) {
			return false;
		}
		const code = request.headers.get('x-2fa-code') ? String(request.headers.get('x-2fa-code')) : undefined;
		const method = request.headers.get('x-2fa-method') ? String(request.headers.get('x-2fa-method')) : undefined;

		await checkCodeForUser({
			user: userId,
			code,
			method,
			options: options && 'twoFactorOptions' in options ? (options as Record<string, any>).twoFactorOptions || {} : {},
			connection,
		});

		return true;
	}

	public getFullRouteName(route: string, method: string): string {
		return `/${this.apiPath || ''}/${route}${method}`;
	}

	protected namedRoutes(route: string, endpoints: Record<string, string> | string[]): string[] {
		const routeActions: string[] = Array.isArray(endpoints) ? endpoints : Object.keys(endpoints);

		return routeActions.map((action) => this.getFullRouteName(route, action));
	}

	private method<TSubPathPattern extends string, TOptions extends TypedOptions, TPathPattern extends `${TBasePath}/${TSubPathPattern}`>(
		method: MinimalRoute['method'],
		subpath: TSubPathPattern,
		options: TOptions,
		action: TypedAction<TOptions, TSubPathPattern>,
	): APIClass<
		TBasePath,
		| TOperations
		| Prettify<
				{
					method: Method;
					path: TPathPattern;
				} & Omit<TOptions, 'response'>
		  >
	> {
		// any thrown refusal answers 403, so every typed route can answer it
		const response = options.response && { ...options.response, 403: validateForbiddenErrorResponse };
		const validation = options.rateLimitBeforeBodyValidation &&
			options.body && {
				validateParams: options.body,
				bodySchema: options.bodySchema ?? options.body.schema,
				body: undefined,
			};
		this.addRoute([subpath], { tags: [], ...options, ...validation, response, typed: true }, { [method.toLowerCase()]: { action } } as any);
		return this;
	}

	get<TSubPathPattern extends string, TOptions extends TypedOptions, TPathPattern extends `${TBasePath}/${TSubPathPattern}`>(
		subpath: TSubPathPattern,
		options: TOptions,
		action: TypedAction<TOptions, TSubPathPattern>,
	): APIClass<
		TBasePath,
		| TOperations
		| Prettify<
				{
					method: 'GET';
					path: TPathPattern;
				} & TOptions
		  >
	> {
		return this.method('GET', subpath, options, action);
	}

	post<TSubPathPattern extends string, TOptions extends TypedOptions, TPathPattern extends `${TBasePath}/${TSubPathPattern}`>(
		subpath: TSubPathPattern,
		options: TOptions,
		action: TypedAction<TOptions, TSubPathPattern>,
	): APIClass<
		TBasePath,
		| TOperations
		| ({
				method: 'POST';
				path: TPathPattern;
		  } & Omit<TOptions, 'response'>)
		| Prettify<
				{
					method: 'POST';
					path: TPathPattern;
				} & TOptions
		  >
	> {
		return this.method('POST', subpath, options, action);
	}

	put<TSubPathPattern extends string, TOptions extends TypedOptions, TPathPattern extends `${TBasePath}/${TSubPathPattern}`>(
		subpath: TSubPathPattern,
		options: TOptions,
		action: TypedAction<TOptions, TSubPathPattern>,
	): APIClass<
		TBasePath,
		| TOperations
		| ({
				method: 'PUT';
				path: TPathPattern;
		  } & Omit<TOptions, 'response'>)
		| Prettify<
				{
					method: 'PUT';
					path: TPathPattern;
				} & TOptions
		  >
	> {
		return this.method('PUT', subpath, options, action);
	}

	delete<TSubPathPattern extends string, TOptions extends TypedOptions, TPathPattern extends `${TBasePath}/${TSubPathPattern}`>(
		subpath: TSubPathPattern,
		options: TOptions,
		action: TypedAction<TOptions, TSubPathPattern>,
	): APIClass<
		TBasePath,
		| TOperations
		| ({
				method: 'DELETE';
				path: TPathPattern;
		  } & Omit<TOptions, 'response'>)
		| Prettify<
				{
					method: 'DELETE';
					path: TPathPattern;
				} & TOptions
		  >
	> {
		return this.method('DELETE', subpath, options, action);
	}

	/**
	 * @deprecated The addRoute method is deprecated. Please use the new route registration methods (get, post, put OR delete).
	 */
	addRoute<TSubPathPattern extends string>(
		subpath: TSubPathPattern,
		operations: Operations<JoinPathPattern<TBasePath, TSubPathPattern>>,
	): void;

	/**
	 * @deprecated The addRoute method is deprecated. Please use the new route registration methods (get, post, put OR delete).
	 */
	addRoute<TSubPathPattern extends string, TPathPattern extends JoinPathPattern<TBasePath, TSubPathPattern>>(
		subpaths: TSubPathPattern[],
		operations: Operations<TPathPattern>,
	): void;

	/**
	 * @deprecated The addRoute method is deprecated. Please use the new route registration methods (get, post, put OR delete).
	 */
	addRoute<TSubPathPattern extends string, TOptions extends Options>(
		subpath: TSubPathPattern,
		options: TOptions,
		operations: Operations<JoinPathPattern<TBasePath, TSubPathPattern>, TOptions>,
	): void;

	/**
	 * @deprecated The addRoute method is deprecated. Please use the new route registration methods (get, post, put OR delete).
	 */
	addRoute<TSubPathPattern extends string, TPathPattern extends JoinPathPattern<TBasePath, TSubPathPattern>, TOptions extends Options>(
		subpaths: TSubPathPattern[],
		options: TOptions,
		operations: Operations<TPathPattern, TOptions>,
	): void;

	/**
	 * @deprecated The addRoute method is deprecated. Please use the new route registration methods (get, post, put OR delete).
	 */
	public addRoute<
		TSubPathPattern extends string,
		TPathPattern extends JoinPathPattern<TBasePath, TSubPathPattern>,
		TOptions extends Options,
	>(subpaths: TSubPathPattern[], options: TOptions, endpoints?: Operations<TPathPattern, TOptions>): void {
		// Note: required if the developer didn't provide options
		if (endpoints === undefined) {
			endpoints = options as unknown as Operations<TPathPattern>;
			options = {} as TOptions;
		}

		const operations = endpoints;

		checkPermissions(options);

		// Allow for more than one route using the same option and endpoints
		if (!Array.isArray(subpaths)) {
			subpaths = [subpaths];
		}
		if (this.shouldAddRateLimitToRoute(options)) {
			this.addRateLimiterRuleForRoutes({
				routes: subpaths,
				rateLimiterOptions: options.rateLimiterOptions || defaultRateLimiterOptions,
				endpoints: operations as unknown as string[],
			});
		}
		subpaths.forEach((route) => {
			// Note: This is required due to Restivus calling `addRoute` in the constructor of itself
			Object.keys(operations).forEach((method) => {
				const _options = { ...options };
				const { tags = ['Missing Documentation'] } = _options as Record<string, any>;

				if (typeof operations[method as keyof Operations<TPathPattern, TOptions>] === 'function') {
					(operations as Record<string, any>)[method] = {
						action: operations[method as keyof Operations<TPathPattern, TOptions>],
					};
				} else {
					const extraOptions: Record<string, any> = { ...operations[method as keyof Operations<TPathPattern, TOptions>] } as Record<
						string,
						any
					>;
					delete extraOptions.action;
					Object.assign(_options, extraOptions);
				}
				// Add a try/catch for each endpoint
				const originalAction: (this: unknown) => Promise<unknown> = (
					operations[method as keyof Operations<TPathPattern, TOptions>] as Record<string, any>
				).action;

				if (options.deprecation && shouldBreakInVersion(options.deprecation.version)) {
					throw new ClientSafeError('error-deprecated', `The endpoint ${route} should be removed`);
				}

				// oxlint-disable-next-line @typescript-eslint/no-this-alias
				const api = this;
				(operations[method as keyof Operations<TPathPattern, TOptions>] as Record<string, any>).action =
					async function _internalRouteActionHandler() {
						this.logger = logger;

						const authToken = this.request.headers.get('x-auth-token');
						this.token = hashLoginToken(String(authToken));

						const objectForRateLimitMatch = {
							IPAddr: this.requestIp,
							route: api.getFullRouteName(route, this.request.method.toLowerCase()),
						};

						let result;

						const connection = { ...generateConnection(this.requestIp, this.request.headers), token: this.token };
						this.connection = connection;

						try {
							if (options.deprecation) {
								parseDeprecation(this, options.deprecation);
							}

							await api.enforceRateLimit(objectForRateLimitMatch, this.request, this.response, this.userId);

							if (_options.validateParams) {
								const requestMethod = this.request.method as Method;
								const validatorFunc =
									typeof _options.validateParams === 'function' ? _options.validateParams : _options.validateParams[requestMethod];

								if (validatorFunc && !validatorFunc(requestMethod === 'GET' ? this.queryParams : this.bodyParams)) {
									throw new ClientSafeError('error-invalid-params', validatorFunc.errors?.map((error) => error.message).join('\n '));
								}
							}
							if (
								this.userId &&
								(await api.processTwoFactor({
									userId: this.userId,
									request: this.request,
									options: _options,
									connection: connection as unknown as IMethodConnection,
								}))
							) {
								this.twoFactorChecked = true;
							}

							this.parseJsonQuery = () => api.parseJsonQuery(this);

							if (options.applyMeteorContext) {
								result = await createMeteorInvocation(connection, this.userId, this.token).applyInvocation(() =>
									originalAction.apply(this),
								);
							} else {
								result = await originalAction.apply(this);
							}
						} catch (e: any) {
							result = ((e: any) => {
								// plain `Error`s carry the code in `message`
								const code = typeof e === 'string' ? e : (e.error ?? e.message);
								const message: string = typeof e === 'string' ? e : e.message;
								if (refusalErrorCodes.has(code)) {
									// a ClientSafeError's message ends in a `[code]` suffix; its reason is the readable part
									return api.forbidden(isClientSafeError(e) ? e.reason : message);
								}
								switch (code) {
									case 'error-too-many-requests':
										return api.tooManyRequests(message);
									case 'error-unauthenticated':
										return api.unauthorized(message);
									default:
										return api.failure(message, e.error, process.env.TEST_MODE ? e.stack : undefined, e);
								}
							})(e);
						} finally {
							delete Accounts._accountData[connection.id];
						}

						return result;
					} as InnerAction<any, any, any>;
				// Allow the endpoints to make usage of the logger which respects the user's settings
				(operations[method as keyof Operations<TPathPattern, TOptions>] as Record<string, any>).logger = logger;
				this.router[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](
					`/${route}`.replaceAll('//', '/'),
					{ ..._options, tags } as TypedOptions,
					authenticationMiddlewareForHono(this, {
						authRequired: options.authRequired,
						authOrAnonRequired: options.authOrAnonRequired,
						userWithoutUsername: options.userWithoutUsername,
						logger,
					}),
					permissionsMiddleware(_options as TypedOptions),
					licenseRequired(_options as TypedOptions, License),
					license(_options as TypedOptions, License),
					(operations[method as keyof Operations<TPathPattern, TOptions>] as Record<string, any>).action,
				);
				this._routes.push({
					path: route,
					options: _options,
					endpoints: operations[method as keyof Operations<TPathPattern, TOptions>] as unknown as Record<string, string>,
				});
			});
		});
	}

	public async authenticatedRoute(routeContext: APIActionContext): Promise<IUser | null> {
		const userId = routeContext.request.headers.get('x-user-id');
		const userToken = routeContext.request.headers.get('x-auth-token');

		if (userId && userToken) {
			return Users.findOne(
				{
					'services.resume.loginTokens.hashedToken': hashLoginToken(userToken),
					'_id': userId,
				},
				{
					projection: getDefaultUserFields(),
				},
			);
		}

		for (const method of this.authMethods) {
			const user = await method(routeContext);

			if (user) {
				return user;
			}
		}

		return null;
	}

	public updateRateLimiterDictionaryForRoute(route: string, numRequestsAllowed: number, intervalTimeInMS?: number): void {
		if (rateLimiterDictionary[route]) {
			rateLimiterDictionary[route].options.numRequestsAllowed =
				numRequestsAllowed ?? rateLimiterDictionary[route].options.numRequestsAllowed;
			rateLimiterDictionary[route].options.intervalTimeInMS = intervalTimeInMS ?? rateLimiterDictionary[route].options.intervalTimeInMS;
			this.reloadRoutesToRefreshRateLimiter();
		}
	}

	protected _initAuth() {
		const loginCompatibility = (bodyParams: Record<string, any>, request: Request): Record<string, any> => {
			// Grab the username or email that the user is logging in with
			const { user, username, email, password, code: bodyCode } = bodyParams;
			let usernameToLDAPLogin = '';

			if (password == null) {
				return bodyParams;
			}

			if (_.without(Object.keys(bodyParams), 'user', 'username', 'email', 'password', 'code').length > 0) {
				return bodyParams;
			}

			const code = bodyCode || request.headers.get('x-2fa-code');

			const auth: Record<string, any> = {
				password,
			};

			if (typeof user === 'string') {
				auth.user = user.includes('@') ? { email: user } : { username: user };
				usernameToLDAPLogin = user;
			} else if (username) {
				auth.user = { username };
				usernameToLDAPLogin = username;
			} else if (email) {
				auth.user = { email };
				usernameToLDAPLogin = email;
			}

			if (auth.user == null) {
				return bodyParams;
			}

			if (auth.password.hashed) {
				auth.password = {
					digest: auth.password as { hashed: string },
					algorithm: 'sha-256',
				};
			}

			const objectToLDAPLogin = {
				ldap: true,
				username: usernameToLDAPLogin,
				ldapPass: auth.password,
				ldapOptions: {},
			};
			if (settings.get<boolean>('LDAP_Enable') && !code) {
				return objectToLDAPLogin;
			}

			if (code) {
				return {
					totp: {
						code,
						login: settings.get('LDAP_Enable') ? objectToLDAPLogin : auth,
					},
				};
			}

			return auth;
		};

		// oxlint-disable-next-line @typescript-eslint/no-this-alias
		const self = this;

		const logout = async function (this: Pick<TypedThis<typeof logoutOptions>, 'token' | 'userId'>) {
			// Remove the given auth token from the user's account
			const hashedToken = this.token;
			const tokenLocation = 'services.resume.loginTokens.hashedToken';
			const index = tokenLocation?.lastIndexOf('.') || 0;
			const tokenPath = tokenLocation?.substring(0, index) || '';
			const tokenFieldName = tokenLocation?.substring(index + 1) || '';
			const tokenToRemove: Record<string, any> = {};
			tokenToRemove[tokenFieldName] = hashedToken;
			const tokenRemovalQuery: Record<string, any> = {};
			tokenRemovalQuery[tokenPath] = tokenToRemove;
			await Users.updateOne(
				{ _id: this.userId },
				{
					$pull: tokenRemovalQuery,
				},
			);

			await Sessions.logoutBySessionIdAndUserId({ loginToken: hashedToken, userId: this.userId });
			void notifyOnUserChangeAsync(async () => {
				const userTokens = await Users.findOneById(this.userId, { projection: { [tokenPath]: 1 } });
				if (!userTokens) {
					return;
				}

				const diff = { [tokenPath]: getNestedProp(userTokens, tokenPath) };

				return { clientAction: 'updated', id: this.userId, diff };
			});

			return { statusCode: 200 as const, body: undefined };
		};

		return this.post(
			'login',
			{
				authRequired: false,
				userWithoutUsername: true,
				body: loginBody,
				rateLimitBeforeBodyValidation: true,
				response: { 200: loginResponse, 401: loginUnauthorized, 500: validateInternalErrorResponse, ...authErrors },
			},
			async function action() {
				const { request } = this;
				const args = loginCompatibility(this.bodyParams, request);

				const invocation = new DDPCommon.MethodInvocation({
					connection: generateConnection(this.requestIp || '', this.request.headers),
				});

				try {
					const auth = await DDP._CurrentInvocation.withValue(invocation as any, async (): Promise<{ id: string; token: string }> =>
						Meteor.callAsync('login', args),
					);
					const user = await Users.findOne(
						{
							_id: auth.id,
						},
						{
							projection: getDefaultUserFields(),
						},
					);

					if (!user) {
						return self.unauthorized();
					}

					return self.success({
						status: 'success' as const,
						data: {
							userId: user._id,
							authToken: auth.token,
							me: await getUserInfo(user || ({} as IUser)),
						},
					});
				} catch (error) {
					if (!isClientSafeError(error)) {
						return self.internalError();
					}

					const result = self.unauthorized();

					// Clients read these to drive 2FA prompts and explain refused logins
					Object.assign(result.body, {
						...(!applyBreakingChanges && { status: 'error' }),
						error: error.error,
						details: error.details,
						message: error.reason || error.message,
						...(error.reason === 'User not found' && {
							error: 'Unauthorized',
							message: 'Unauthorized',
						}),
					});
					return result;
				}
			},
		)
			.get('logout', { ...logoutOptions, deprecated: true }, function action() {
				console.warn('Warning: Default logout via GET will be removed in Restivus v1.0. Use POST instead.');
				console.warn('    See https://github.com/kahmali/meteor-restivus/issues/100');
				return logout.call(this);
			})
			.post('logout', logoutOptions, logout);
	}
}

type DefaultAuthRoutes = ExtractRoutesFromAPI<ReturnType<APIClass<'/v1'>['_initAuth']>>;
type DefaultAuthEndpoints = { [Path in keyof DefaultAuthRoutes]: Prettify<DefaultAuthRoutes[Path]> };

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends DefaultAuthEndpoints {}
}
