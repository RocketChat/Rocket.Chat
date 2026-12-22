import { isExternalServiceTrigger } from '@rocket.chat/core-typings';
import { LivechatTrigger } from '@rocket.chat/models';
import {
	ajv,
	isLivechatTriggerWebhookCallParams,
	isLivechatTriggerWebhookTestParams,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { documentedParameters } from '../../../../../server/api/lib/documentedParameters';
import { settings } from '../../../../../server/settings';
import { callTriggerExternalService } from './lib/triggers';

type ExternalServiceTriggerResponse = {
	triggerId: string;
	response: {
		statusCode: number;
		contents: { msg: string; order: number }[];
	};
};

const externalServiceTriggerResponseSchema = ajv.compile<ExternalServiceTriggerResponse>({
	type: 'object',
	properties: {
		triggerId: { type: 'string' },
		response: {
			type: 'object',
			properties: {
				statusCode: { type: 'number' },
				contents: {
					type: 'array',
					items: {
						type: 'object',
						properties: { msg: { type: 'string' }, order: { type: 'number' } },
						required: ['msg', 'order'],
					},
				},
			},
			required: ['statusCode', 'contents'],
			additionalProperties: false,
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['triggerId', 'response', 'success'],
	additionalProperties: false,
});

const externalServiceTriggerErrorSchema = ajv.compile<{
	success: false;
	error?: string;
	errorType?: string;
	stack?: string;
	triggerId?: string;
	response?: string;
	fallbackMessage?: string;
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [false] },
		error: { type: 'string' },
		errorType: { type: 'string' },
		stack: { type: 'string' },
		triggerId: { type: 'string' },
		response: { type: 'string' },
		fallbackMessage: { type: 'string' },
	},
	required: ['success'],
	additionalProperties: false,
});

const livechatTriggersEndpoints = API.v1.post(
	'livechat/triggers/external-service/test',
	{
		summary: 'Test Trigger with External Service',
		tags: ['Livechat Triggers'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Test your Livechat trigger setup with external service using this endpoint. Make sure that you have created the <a href='https://docs.rocket.chat/docs/livechat-triggers' target='_blank'>trigger</a>. Permission required: \`view-livechat-manager\`. Rate limit applies: 15 requests per 60000 milliseconds.`,
		examples: {
			body: {
				'Example 1': {
					value: {
						webhookUrl: 'https://webhook.site/2f5df6a1-592c-4d9f-8f36-ab15ca3caf23',
						timeout: '10000',
						fallbackMessage: 'Request timeout',
					},
				},
			},
			response: {
				200: {
					'Example 1': {
						value: {
							triggerId: 'test-trigger',
							response: {
								statusCode: 200,
								contents: [
									{
										msg: 'Welcome to our support center, Morgan! How can we assist you today?',
										order: 0,
									},
									{
										msg: "Feel free to ask any questions you have. We're here to help!",
										order: 1,
									},
								],
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'webhookUrl' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['view-livechat-manager'],
		body: isLivechatTriggerWebhookTestParams,
		rateLimiterOptions: { numRequestsAllowed: 15, intervalTimeInMS: 60000 },
		license: ['livechat-enterprise'],
		response: {
			200: externalServiceTriggerResponseSchema,
			400: externalServiceTriggerErrorSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { webhookUrl, timeout, fallbackMessage, extraData: clientParams } = this.bodyParams;

		const token = settings.get<string>('Livechat_secret_token');

		if (!token) {
			throw new Error('Livechat secret token is not configured');
		}

		const body = {
			metadata: clientParams,
			visitorToken: '1234567890',
		};

		const headers = {
			'Accept': 'application/json',
			'Content-Type': 'application/json',
			'X-RocketChat-Livechat-Token': token,
		};

		const response = await callTriggerExternalService({
			url: webhookUrl,
			timeout,
			fallbackMessage,
			body,
			headers,
		});

		if (response.error) {
			return API.v1.failure({
				triggerId: 'test-trigger',
				...response,
			});
		}

		return API.v1.success({
			triggerId: 'test-trigger',
			...response,
		});
	},
);

API.v1.post(
	'livechat/triggers/:_id/external-service/call',
	{
		summary: "Call a Trigger's External Service",
		tags: ['Livechat Triggers'],
		params: documentedParameters({ _id: z.string().describe('ID of the Livechat trigger whose external service is called.') }),
		authRequired: false,
		rateLimiterOptions: {
			numRequestsAllowed: 10,
			intervalTimeInMS: 60000,
		},
		body: isLivechatTriggerWebhookCallParams,
		license: ['livechat-enterprise'],
		response: {
			200: externalServiceTriggerResponseSchema,
			400: externalServiceTriggerErrorSchema,
		},
	},
	async function action() {
		const { _id: triggerId } = this.urlParams;
		const { token: visitorToken, extraData } = this.bodyParams;

		const trigger = await LivechatTrigger.findOneById(triggerId);

		if (!trigger) {
			throw new Error('Invalid trigger');
		}

		if (!trigger?.actions.length || !isExternalServiceTrigger(trigger)) {
			throw new Error('Trigger is not configured to use an external service');
		}

		const { params: { serviceTimeout = 5000, serviceUrl, serviceFallbackMessage = 'trigger-default-fallback-message' } = {} } =
			trigger.actions[0];

		if (!serviceUrl) {
			throw new Error('Invalid service URL');
		}

		const token = settings.get<string>('Livechat_secret_token');

		if (!token) {
			throw new Error('Livechat secret token is not configured');
		}

		const body = {
			metadata: extraData,
			visitorToken,
		};

		const headers = {
			'Accept': 'application/json',
			'Content-Type': 'application/json',
			'X-RocketChat-Livechat-Token': token,
		};

		const response = await callTriggerExternalService({
			url: serviceUrl,
			timeout: serviceTimeout,
			fallbackMessage: serviceFallbackMessage,
			body,
			headers,
		});

		if (response.error) {
			return API.v1.failure({
				triggerId,
				...response,
			});
		}

		return API.v1.success({
			triggerId,
			...response,
		});
	},
);

type LivechatTriggersEndpoints = ExtractRoutesFromAPI<typeof livechatTriggersEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatTriggersEndpoints {}
}
