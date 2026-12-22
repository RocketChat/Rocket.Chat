import { ClientSafeError } from '@rocket.chat/core-services';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import type { FederatedToken } from '../lib/livekit/federatedToken';
import { getFederatedToken } from '../lib/livekit/federatedToken';
import { FEDERATED_TOKENS_PER_ADDRESS, consumeFederatedTokenAllowance } from '../lib/livekit/federatedTokenAllowance';

const federatedTokenResponseSchema = ajv.compile<FederatedToken>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		serverUrl: { type: 'string' },
		token: { type: 'string' },
	},
	required: ['success', 'serverUrl', 'token'],
	additionalProperties: false,
});

const federatedTokenQuerySchema = ajv.compile<{ callId: string; serverName: string; transport: string }>({
	type: 'object',
	properties: {
		callId: { type: 'string', minLength: 1 },
		serverName: { type: 'string', minLength: 1 },
		transport: { type: 'string', minLength: 1 },
	},
	required: ['callId', 'serverName', 'transport'],
	additionalProperties: false,
});

API.v1.get(
	'video-conference.federatedToken',
	{
		summary: "Get a Token for Another Homeserver's SFU in a Federated Video Conference",
		tags: ['Video Conference'],
		description: `Gets the caller a subscribe-only token for the SFU of another homeserver in a federated call, from that homeserver's token service. Answers 500 when that service does not answer with a token.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
		parameterDescriptions: {
			callId: 'ID of the federated video conference call.',
			serverName: 'Server name of the homeserver whose SFU carries the members to watch.',
			transport: "That SFU's transport, as the roster entries of the members it carries name it.",
		},
		authRequired: true,
		query: federatedTokenQuerySchema,
		// The ceiling for one address; each user has a smaller allowance of their own, counted in the action.
		rateLimiterOptions: FEDERATED_TOKENS_PER_ADDRESS,
		response: {
			200: federatedTokenResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			429: validateInternalErrorResponse,
			500: validateInternalErrorResponse,
		},
	},
	async function action() {
		const allowance = consumeFederatedTokenAllowance(this.userId);
		if (!allowance.allowed) {
			const seconds = Math.ceil(allowance.timeToReset / 1000);
			throw new ClientSafeError(
				'error-too-many-requests',
				`Too many requests. Please slow down. You must wait ${seconds} seconds before trying this endpoint again.`,
				{ timeToReset: allowance.timeToReset, seconds },
			);
		}

		const { callId, serverName, transport } = this.queryParams;
		const result = await getFederatedToken(callId, this.user, serverName, transport);

		if ('token' in result) {
			return API.v1.success(result.token);
		}

		if (result.error === 'forbidden') {
			return API.v1.forbidden();
		}

		// The request was fine: it is the other homeserver's token service that did not answer with a token.
		if (result.error === 'error-videoconf-federated-token-failed') {
			return API.v1.internalError(result.error);
		}

		return API.v1.failure(result.error);
	},
);
