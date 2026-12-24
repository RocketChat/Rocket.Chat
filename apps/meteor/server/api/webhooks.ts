import { isClientSafeError } from '@rocket.chat/core-services';
import type { IIncomingIntegration, IIntegration, IOutgoingIntegration, IUser, RequiredField } from '@rocket.chat/core-typings';
import { mountRouter } from '@rocket.chat/http-router';
import { Integrations, Users } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import type { IntegrationsHooksAddProps, IntegrationsHooksRemoveProps } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isIntegrationsHooksAddSchema,
	isIntegrationsHooksRemoveSchema,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import _ from 'underscore';
import * as z from 'zod';

import { isPlainObject } from '../../lib/utils/isPlainObject';
import { hasPermissionAsync } from '../lib/authorization/hasPermission';
import { httpApp } from '../lib/http/httpServer';
import { IsolatedVMScriptEngine } from '../lib/integrations/lib/isolated-vm/isolated-vm';
import { incomingLogger, integrationLogger } from '../lib/integrations/logger';
import type { WebhookResponseItem } from '../lib/messages/processWebhookMessage';
import { processWebhookMessage } from '../lib/messages/processWebhookMessage';
import { metrics } from '../lib/metrics';
import { addOutgoingIntegration } from '../meteor-methods/integrations/outgoing/addOutgoingIntegration';
import { deleteOutgoingIntegration } from '../meteor-methods/integrations/outgoing/deleteOutgoingIntegration';
import { settings } from '../settings';
import type { RateLimiterOptions } from './api';
import { API, defaultRateLimiterOptions } from './api';
import type { ExtractRoutesFromAPI } from './ApiClass';
import { APIClass, refusalErrorCodes } from './ApiClass';
import type { FailureResult, ForbiddenResult, InternalError, NotFoundResult, SuccessResult, UnavailableResult } from './definition';
import { documentedParameters } from './lib/documentedParameters';
import type { RateLimiterOptionsToCheck } from './lib/routeRateLimiters';
import type { APIActionContext } from './router';
import { loggerMiddleware } from './v1/middlewares/logger';
import { metricsMiddleware } from './v1/middlewares/metrics';
import { tracerSpanMiddleware } from './v1/middlewares/tracer';

const ivmEngine = new IsolatedVMScriptEngine(true);

function getEngine(_integration: IIntegration): IsolatedVMScriptEngine<true> {
	return ivmEngine;
}

type IntegrationRequest = Request & { integration: IIncomingIntegration };

type IntegrationThis = {
	request: Request;
	urlParams: Record<string, string>;
	queryParams: unknown;
	bodyParams: unknown;
	user: RequiredField<IUser, 'username'>;
};

async function createIntegration(options: IntegrationsHooksAddProps, user: IUser): Promise<IOutgoingIntegration | undefined> {
	incomingLogger.info({ msg: 'Add integration', integration: options.name });
	incomingLogger.debug({ options });

	switch (options.event) {
		case 'newMessageOnChannel':
			if (options.data == null) {
				options.data = {};
			}
			if (options.data.channel_name?.indexOf('#') === -1) {
				options.data.channel_name = `#${options.data.channel_name}`;
			}
			return addOutgoingIntegration(user._id, {
				username: 'rocket.cat',
				urls: [options.target_url],
				name: options.name,
				channel: options.data.channel_name,
				triggerWords: options.data.trigger_words,
				type: 'webhook-outgoing',
				event: 'sendMessage',
				token: Random.id(24),
				scriptEnabled: false,
				script: '',
				enabled: true,
				_id: Random.id(),
				_updatedAt: new Date(),
			});
		case 'newMessageToUser':
			if (options.data?.username?.indexOf('@') === -1) {
				options.data.username = `@${options.data.username}`;
			}
			if (!options.data?.username) {
				throw new Error('username-required');
			}

			return addOutgoingIntegration(user._id, {
				username: 'rocket.cat',
				urls: [options.target_url],
				name: options.name,
				channel: options.data.username,
				triggerWords: options.data.trigger_words,
				_id: '',
				type: 'webhook-outgoing',
				token: '',
				scriptEnabled: false,
				script: '',
				enabled: false,
				_updatedAt: new Date(),
				event: 'sendMessage',
			});
	}
}

async function removeIntegration(this: {
	bodyParams: IntegrationsHooksRemoveProps;
	user: IUser;
}): Promise<SuccessResult<void> | NotFoundResult> {
	const { bodyParams: options, user } = this;
	incomingLogger.info('Remove integration');
	incomingLogger.debug({ options });

	const integrationToRemove = await Integrations.findOneByUrl(options.target_url);
	if (!integrationToRemove) {
		return API.v1.notFound('integration-not-found');
	}

	await deleteOutgoingIntegration(integrationToRemove._id, user._id);

	return API.v1.success();
}

/**
 * Slack/GitHub-style webhooks send JSON wrapped in a `payload` field
 * with Content-Type: application/x-www-form-urlencoded (e.g. `payload={"text":"hello"}`).
 * This function unwraps it so integrations receive the parsed JSON directly.
 */
function getBodyParams(bodyParams: unknown, request: Request): Record<string, unknown> {
	if (!isPlainObject(bodyParams)) {
		return {};
	}

	if (
		request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') &&
		Object.keys(bodyParams).length === 1 &&
		typeof bodyParams.payload === 'string'
	) {
		try {
			const parsed = JSON.parse(bodyParams.payload);

			// Valid JSON must be an object, not an array or primitive
			if (!isPlainObject(parsed)) {
				throw new Error('Integration payload must be a JSON object, not an array or primitive');
			}

			return parsed;
		} catch (err) {
			// Invalid JSON -> return original bodyParams (backward compatibility)
			if (err instanceof SyntaxError) {
				return bodyParams;
			}
			throw err;
		}
	}

	return bodyParams;
}

async function buildIntegrationScriptRequest(
	context: IntegrationThis,
	body: ReadableStream<Uint8Array> | null,
	bodyParams: Record<string, unknown>,
) {
	const buffers = [];
	if (body) {
		const reader = body.getReader();
		for (let result = await reader.read(); !result.done; result = await reader.read()) {
			buffers.push(result.value);
		}
	}
	const contentRaw = Buffer.concat(buffers).toString('utf8');
	const url = new URL(context.request.url);
	const query = isPlainObject(context.queryParams) ? context.queryParams : {};

	return {
		url: {
			query,
			hash: url.hash,
			search: url.search,
			pathname: url.pathname,
			path: context.request.url,
		},
		url_raw: context.request.url,
		url_params: context.urlParams,
		content: bodyParams,
		content_raw: contentRaw,
		headers: Object.fromEntries(context.request.headers.entries()),
		body: bodyParams,
		user: {
			_id: context.user._id,
			name: context.user.name || '',
			username: context.user.username,
		},
	};
}

function getWebhookMessageErrorResult(err: any) {
	incomingLogger.error({ msg: 'Error processing webhook message', err });
	const code = err?.error || err?.message || 'Unknown error';
	if (code === 'error-invalid-room') {
		return API.v1.notFound(code);
	}
	if (refusalErrorCodes.has(code)) {
		return API.v1.forbidden(isClientSafeError(err) ? err.reason : code);
	}
	return API.v1.failure(code);
}

type ScriptResponse = Record<string, unknown> | unknown[] | string | number | boolean;

async function executeIntegrationRest(
	this: IntegrationThis,
): Promise<
	| SuccessResult<ScriptResponse | void>
	| FailureResult<string>
	| FailureResult<{ responses: WebhookResponseItem[] }>
	| ForbiddenResult
	| NotFoundResult
	| InternalError<string>
	| UnavailableResult<string>
> {
	const { integration } = this.request as IntegrationRequest;
	incomingLogger.info({ msg: 'Post integration:', integration: integration.name });
	incomingLogger.debug({ urlParams: this.urlParams, bodyParams: this.bodyParams });

	if (integration.enabled !== true) {
		return API.v1.unavailable('Service Unavailable');
	}

	if (!(await hasPermissionAsync(this.user, 'message-impersonate'))) {
		incomingLogger.error({
			msg: 'Error trying to execute integration',
			integration: integration.name,
			error: 'The assigned user from the integration must have the message-impersonate permission.',
		});
		return API.v1.forbidden('error-user-lacks-message-impersonate-permission');
	}

	const defaultValues = {
		channel: integration.channel,
		alias: integration.alias || '',
		avatar: integration.avatar || '',
		emoji: integration.emoji || '',
	};

	const scriptEngine = getEngine(integration);

	let bodyParams: Record<string, unknown>;
	try {
		bodyParams = getBodyParams(this.bodyParams, this.request);
	} catch (err) {
		return API.v1.failure(err instanceof Error ? err.message : String(err));
	}

	const separateResponse = bodyParams.separateResponse === true;
	let scriptResponse: ScriptResponse | undefined;

	if (scriptEngine.integrationHasValidScript(integration)) {
		const request = await buildIntegrationScriptRequest(this, this.request.body, bodyParams);

		try {
			const result = await scriptEngine.processIncomingRequest({
				integration,
				request,
			});

			if (!result) {
				incomingLogger.debug({
					msg: 'Process Incoming Request result of Trigger has no data',
					integration: integration.name,
				});
				return API.v1.success();
			}
			if (result?.error) {
				return API.v1.failure(result.error);
			}

			bodyParams = result?.content;

			if (!('separateResponse' in bodyParams)) {
				bodyParams.separateResponse = separateResponse;
			}

			scriptResponse = result.response;
			if (result.user) {
				this.user = result.user;
			}

			incomingLogger.debug({
				msg: 'Process Incoming Request result of Trigger',
				integration: integration.name,
				result: bodyParams,
			});
		} catch (err) {
			incomingLogger.error({
				msg: 'Error running Script in Trigger',
				integration: integration.name,
				script: integration.scriptCompiled,
				err,
			});
			return API.v1.internalError('error-running-script');
		}
	}

	if (!bodyParams || (_.isEmpty(bodyParams) && !integration.scriptEnabled)) {
		return API.v1.success();
	}

	if ((bodyParams.channel || bodyParams.roomId) && !integration.overrideDestinationChannelEnabled) {
		return API.v1.forbidden('overriding destination channel is disabled for this integration');
	}

	bodyParams.bot = { i: integration._id };

	try {
		const messageResponse = await processWebhookMessage(bodyParams, this.user, defaultValues);
		if (_.isEmpty(messageResponse)) {
			return API.v1.internalError('unknown-error');
		}

		if (scriptResponse) {
			incomingLogger.debug({ msg: 'response', response: scriptResponse });
			return API.v1.success(scriptResponse);
		}
		if (bodyParams.separateResponse) {
			const allFailed = messageResponse.every((response) => 'error' in response && response.error);
			if (allFailed) {
				return API.v1.failure({ responses: messageResponse });
			}
			return API.v1.success({ responses: messageResponse });
		}
		return API.v1.success();
	} catch (err: any) {
		return getWebhookMessageErrorResult(err);
	}
}

type IntegrationSampleBody = {
	token: string;
	channel_id: string;
	channel_name: string;
	timestamp: string;
	user_id: string;
	user_name: string;
	text: string;
	trigger_word: string;
};

function integrationSampleRest(): { statusCode: 200; body: IntegrationSampleBody[] } {
	incomingLogger.info('Sample Integration');
	return {
		statusCode: 200,
		body: [
			{
				token: Random.id(24),
				channel_id: Random.id(),
				channel_name: 'general',
				timestamp: new Date().toISOString(),
				user_id: Random.id(),
				user_name: 'rocket.cat',
				text: 'Sample text 1',
				trigger_word: 'Sample',
			},
			{
				token: Random.id(24),
				channel_id: Random.id(),
				channel_name: 'general',
				timestamp: new Date().toISOString(),
				user_id: Random.id(),
				user_name: 'rocket.cat',
				text: 'Sample text 2',
				trigger_word: 'Sample',
			},
			{
				token: Random.id(24),
				channel_id: Random.id(),
				channel_name: 'general',
				timestamp: new Date().toISOString(),
				user_id: Random.id(),
				user_name: 'rocket.cat',
				text: 'Sample text 3',
				trigger_word: 'Sample',
			},
		],
	};
}

function integrationInfoRest() {
	incomingLogger.info('Info integration');
	return API.v1.success();
}

class WebHookAPI extends APIClass<'/hooks'> {
	override async authenticatedRoute(routeContext: APIActionContext): Promise<IUser | null> {
		const { integrationId, token } = routeContext.urlParams;
		const integration = await Integrations.findOneByIdAndToken<IIncomingIntegration>(integrationId, decodeURIComponent(token));

		if (!integration) {
			incomingLogger.info({ msg: 'Invalid integration id or token', integrationId, token });

			throw new Error('Invalid integration id or token provided.');
		}

		routeContext.request.headers.set('x-auth-token', token);

		(routeContext.request as IntegrationRequest).integration = integration;

		return Users.findOneById(integration.userId);
	}

	override shouldAddRateLimitToRoute(options: { rateLimiterOptions?: RateLimiterOptions | boolean }): boolean {
		const { rateLimiterOptions } = options;
		return (
			(typeof rateLimiterOptions === 'object' || rateLimiterOptions === undefined) &&
			!process.env.TEST_MODE &&
			Boolean(defaultRateLimiterOptions.numRequestsAllowed && defaultRateLimiterOptions.intervalTimeInMS)
		);
	}

	override async shouldVerifyRateLimit(): Promise<boolean> {
		return (
			settings.get('API_Enable_Rate_Limiter') === true &&
			(process.env.NODE_ENV !== 'development' || settings.get('API_Enable_Rate_Limiter_Dev') === true)
		);
	}

	override async enforceRateLimit(
		objectForRateLimitMatch: RateLimiterOptionsToCheck,
		request: Request,
		response: Response,
		userId: string,
	): Promise<void> {
		const route = new URL(request.url).pathname.replace(`/${this.apiPath}`, '');
		const nameRoute = this.getFullRouteName(route, request.method.toLowerCase());
		if (!this.getRateLimiter(nameRoute)) {
			this.addRateLimiterRuleForRoutes({
				routes: [route],
				rateLimiterOptions: defaultRateLimiterOptions,
				endpoints: {
					post: 'executeIntegrationRest',
					get: 'executeIntegrationRest',
				},
			});
		}

		const integrationForRateLimitMatch = objectForRateLimitMatch;
		integrationForRateLimitMatch.route = nameRoute;

		await super.enforceRateLimit(integrationForRateLimitMatch, request, response, userId);
	}
}

export const Api = new WebHookAPI({
	enableCors: true,
	apiPath: 'hooks/',
	useDefaultAuth: false,
	prettyJson: process.env.NODE_ENV === 'development',
});

Api.router
	.use(
		metricsMiddleware({
			basePathRegex: new RegExp(/^\/hooks\//),
			api: Api,
			settings,
			endpointTimeSummary: metrics.rocketchatRestApi,
			endpointTimeHistogram: metrics.rocketchatRestApiSeconds,
			responseSizeHistogram: metrics.rocketchatRestApiResponseSizeBytes,
			activeRequestsGauge: metrics.rocketchatRestApiActiveRequests,
		}),
	)
	.use(tracerSpanMiddleware)
	.use(loggerMiddleware(integrationLogger));

// the token in the path authenticates the request, not the `X-User-Id` and `X-Auth-Token` headers
const hookOptions = {
	authRequired: true as const,
	security: [],
	params: documentedParameters({
		integrationId: z.string().describe('The ID of the incoming integration.'),
		userId: z
			.string()
			.describe('Accepted for compatibility; it does not identify the user. Integration scripts receive it in `url_params`.'),
		token: z.string().describe('The token of the incoming integration. It authenticates the request.'),
	}),
};
const commonErrors = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
	429: validateInternalErrorResponse,
};
const successSchema = { type: 'object', properties: { success: { const: true } }, required: ['success'] };
const emptySuccess = ajv.compile<void>({ ...successSchema, additionalProperties: false });
const executeSuccessResponse = ajv.compile<ScriptResponse | void>({
	// Falsy script responses fall back to the normal delivery response.
	not: { enum: [false, 0, '', null] },
	anyOf: [successSchema, { type: 'array', items: {} }, { type: ['string', 'number', 'boolean'] }],
});

const executeErrorResponse = ajv.compile<{ success: false; [key: string]: unknown } | unknown[]>({
	anyOf: [
		{
			type: 'object',
			description: 'Integration scripts may include their own fields in an error response.',
			properties: { success: { const: false } },
			required: ['success'],
			additionalProperties: true,
		},
		{ type: 'array', items: {} },
	],
});

const executeQuery = ajvQuery.compile<Record<string, unknown>>({
	type: 'object',
	description: 'Any query parameters. The integration script receives them in `request.url.query`.',
});

const executeBody = ajv.compile<unknown>({});

const sampleResponse = ajv.compile<IntegrationSampleBody[]>({
	type: 'array',
	items: {
		type: 'object',
		properties: {
			token: { type: 'string' },
			channel_id: { type: 'string' },
			channel_name: { type: 'string' },
			timestamp: { type: 'string', format: 'date-time' },
			user_id: { type: 'string' },
			user_name: { type: 'string' },
			text: { type: 'string' },
			trigger_word: { type: 'string' },
		},
		required: ['token', 'channel_id', 'channel_name', 'timestamp', 'user_id', 'user_name', 'text', 'trigger_word'],
		additionalProperties: false,
	},
});

const addIntegrationResponse = ajv.compile<IOutgoingIntegration | void>({
	...successSchema,
	anyOf: [{ $ref: '#/components/schemas/IOutgoingIntegration' }, { maxProperties: 1 }],
});

const executeOptions = {
	...hookOptions,
	response: {
		...commonErrors,
		200: executeSuccessResponse,
		400: executeErrorResponse,
		404: validateNotFoundErrorResponse,
		500: validateInternalErrorResponse,
		503: validateInternalErrorResponse,
	},
};
const executeGetOptions = {
	...executeOptions,
	summary: 'Trigger an Incoming Webhook',
	tags: ['Incoming Webhooks'] as const,
	query: executeQuery,
};
const executePostOptions = {
	...executeOptions,
	summary: 'Trigger an Incoming Webhook',
	tags: ['Incoming Webhooks'] as const,
	body: executeBody,
};
const sampleOptions = {
	...hookOptions,
	summary: 'Get Sample Data for an Integration',
	tags: ['Integration'] as const,
	response: {
		...commonErrors,
		200: sampleResponse,
	},
};
const infoOptions = {
	...hookOptions,
	summary: 'Check an Integration Token',
	tags: ['Integration'] as const,
	response: { ...commonErrors, 200: emptySuccess },
};
const addOptions = {
	...hookOptions,
	summary: 'Add an Outgoing Integration',
	tags: ['Integration'] as const,
	body: isIntegrationsHooksAddSchema,
	response: {
		...commonErrors,
		200: addIntegrationResponse,
	},
};
const removeOptions = {
	...hookOptions,
	summary: 'Remove an Outgoing Integration',
	tags: ['Integration'] as const,
	body: isIntegrationsHooksRemoveSchema,
	response: { ...commonErrors, 200: emptySuccess, 404: validateNotFoundErrorResponse },
};

async function addIntegration(this: { bodyParams: IntegrationsHooksAddProps; user: IUser }) {
	const integration = await createIntegration(this.bodyParams, this.user);
	return integration ? API.v1.success(integration) : API.v1.success();
}

const hookEndpoints = Api.post(':integrationId/:userId/:token', executePostOptions, executeIntegrationRest)
	.get(':integrationId/:userId/:token', executeGetOptions, executeIntegrationRest)
	.post(':integrationId/:token', executePostOptions, executeIntegrationRest)
	.get(':integrationId/:token', executeGetOptions, executeIntegrationRest)
	.get('sample/:integrationId/:userId/:token', sampleOptions, integrationSampleRest)
	.get('sample/:integrationId/:token', sampleOptions, integrationSampleRest)
	.get('info/:integrationId/:userId/:token', infoOptions, integrationInfoRest)
	.get('info/:integrationId/:token', infoOptions, integrationInfoRest)
	.post('add/:integrationId/:userId/:token', addOptions, addIntegration)
	.post('add/:integrationId/:token', addOptions, addIntegration)
	.post('remove/:integrationId/:userId/:token', removeOptions, removeIntegration)
	.post('remove/:integrationId/:token', removeOptions, removeIntegration);

type HookEndpoints = ExtractRoutesFromAPI<typeof hookEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends HookEndpoints {}
}

mountRouter(httpApp, Api.router);
