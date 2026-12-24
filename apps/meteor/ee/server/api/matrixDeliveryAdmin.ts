import { federationSDK } from '@rocket.chat/federation-matrix';
import {
	ajv,
	ajvQuery,
	type MatrixDeliveryPage,
	type MatrixDeliveryRetry,
	type MatrixDeliveryStatus,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import Ajv from 'ajv';

import { API } from '../../../server/api/api';
import type { TypedOptions } from '../../../server/api/definition';
import { hasPermissionAsync } from '../../../server/lib/authorization/hasPermission';
import { settings } from '../../../server/settings';

const destination = { type: 'string', maxLength: 255, pattern: '^(?:[A-Za-z0-9.-]+|\\[[0-9a-fA-F:.]+\\])(?::[0-9]{1,5})?$' };
const sequence = { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
const count = { type: 'integer', minimum: 0 };
const errors = {
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
	500: validateInternalErrorResponse,
};
const operator = {
	tags: ['Federation'] as const,
	description: `### Changelog
| Version | Description |
| ------- | ----------- |
| 9.3.0   | Added |
`,
	authRequired: true,
	license: ['federation'],
	rateLimiterOptions: { numRequestsAllowed: 30, intervalTimeInMS: 60_000 },
} satisfies Omit<TypedOptions, 'response'>;

API.v1.get(
	'federation.delivery',
	{
		...operator,
		summary: 'List Matrix Delivery Destinations',
		query: ajvQuery.compile<MatrixDeliveryPage>({
			type: 'object',
			properties: {
				destination: { ...destination, description: 'Return only this Matrix server name. Cannot be combined with `after`.' },
				after: {
					...destination,
					description: 'List destinations after this server name, excluding it. Cannot be combined with `destination`.',
				},
				limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Maximum number of destinations to return. Defaults to 25.' },
			},
			not: { required: ['destination', 'after'] },
			additionalProperties: false,
		}),
		response: {
			...errors,
			200: ajv.compile<{ success: true; destinations: MatrixDeliveryStatus[]; more: boolean }>({
				type: 'object',
				properties: {
					success: { const: true },
					more: { type: 'boolean' },
					destinations: {
						type: 'array',
						maxItems: 100,
						items: {
							type: 'object',
							properties: {
								destination,
								sequence,
								pending: count,
								oldestAge: count,
								attempts: count,
								blocked: { enum: ['requires-client-retry', 'authorization-revoked', 'cancellation-refused'] },
								refusalStatus: { type: 'integer', minimum: 100, maximum: 599 },
								barrier: { type: 'boolean' },
								inFlight: { type: 'boolean' },
								retryAfter: count,
							},
							required: ['destination', 'sequence', 'pending', 'oldestAge', 'attempts', 'barrier', 'inFlight', 'retryAfter'],
							additionalProperties: false,
						},
					},
				},
				required: ['success', 'destinations', 'more'],
				additionalProperties: false,
			}),
		},
	},
	async function action() {
		if (!settings.get('Federation_Service_Enabled') || !(await hasPermissionAsync(this.userId, 'edit-privileged-setting'))) {
			return API.v1.forbidden();
		}
		try {
			return API.v1.success(await federationSDK.getDeliveryDestinations(this.queryParams));
		} catch {
			return API.v1.internalError('Matrix delivery status unavailable');
		}
	},
);

API.v1.post(
	'federation.delivery.retry',
	{
		...operator,
		summary: 'Retry Matrix Delivery',
		rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 60_000 },
		// Never coerce an operator's consent or the sequence of the inspected transaction.
		body: new Ajv().compile<MatrixDeliveryRetry>({
			type: 'object',
			properties: { destination, sequence, barrier: { type: 'boolean' } },
			required: ['destination', 'sequence'],
			additionalProperties: false,
		}),
		response: {
			...errors,
			200: ajv.compile<{ success: true; scheduled: boolean }>({
				type: 'object',
				properties: { success: { const: true }, scheduled: { type: 'boolean' } },
				required: ['success', 'scheduled'],
				additionalProperties: false,
			}),
		},
	},
	async function action() {
		if (!settings.get('Federation_Service_Enabled') || !(await hasPermissionAsync(this.userId, 'edit-privileged-setting'))) {
			return API.v1.forbidden();
		}
		const { destination, sequence, barrier } = this.bodyParams;
		try {
			return API.v1.success({ scheduled: await federationSDK.retryDelivery(destination, sequence, barrier) });
		} catch {
			return API.v1.internalError('Matrix delivery retry unavailable');
		}
	},
);
