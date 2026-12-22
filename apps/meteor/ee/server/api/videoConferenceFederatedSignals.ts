import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import type { FederatedSignalResult } from '../lib/livekit/federatedSignals';
import { sendFederatedHand, sendFederatedReaction } from '../lib/livekit/federatedSignals';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const handBodySchema = ajv.compile<{ callId: string; raised: boolean }>({
	type: 'object',
	properties: {
		callId: { type: 'string', minLength: 1 },
		raised: { type: 'boolean' },
	},
	required: ['callId', 'raised'],
	additionalProperties: false,
});

const reactionBodySchema = ajv.compile<{ callId: string; emoji: string }>({
	type: 'object',
	properties: {
		callId: { type: 'string', minLength: 1 },
		// Meant for one emoji with its modifiers and joiners; only the length is checked, as other servers do.
		emoji: { type: 'string', minLength: 1, maxLength: 32, pattern: '\\S' },
	},
	required: ['callId', 'emoji'],
	additionalProperties: false,
});

const responses = {
	200: successResponseSchema,
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
	500: validateInternalErrorResponse,
};

const answer = (result: FederatedSignalResult) => {
	if ('sent' in result) {
		return API.v1.success();
	}

	if (result.error === 'forbidden') {
		return API.v1.forbidden();
	}

	// The request was fine: it is the other servers that could not be told.
	if (result.error === 'error-videoconf-federated-signal-failed') {
		return API.v1.internalError(result.error);
	}

	return API.v1.failure(result.error);
};

API.v1.post(
	'video-conference.hand',
	{
		summary: 'Raise or Lower a Hand in a Federated Video Conference',
		tags: ['Video Conference'],
		description: `Tells the other servers in a federated call that the caller raised or lowered their hand. Lowering is accepted even while calls in federated rooms are off. Answers 500 when the other servers could not be told.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
		parameterDescriptions: {
			callId: 'ID of the federated video conference call.',
			raised: 'Whether the hand goes up or down.',
		},
		authRequired: true,
		body: handBodySchema,
		rateLimiterOptions: { numRequestsAllowed: 30, intervalTimeInMS: 60000 },
		response: responses,
	},
	async function action() {
		return answer(await sendFederatedHand(this.bodyParams.callId, this.user, this.bodyParams.raised));
	},
);

API.v1.post(
	'video-conference.reaction',
	{
		summary: 'Send a Reaction in a Federated Video Conference',
		tags: ['Video Conference'],
		description: `Tells the other servers in a federated call about the caller's reaction. Answers 500 when the other servers could not be told.

### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Added |`,
		parameterDescriptions: {
			callId: 'ID of the federated video conference call.',
			emoji: 'The emoji to show.',
		},
		authRequired: true,
		body: reactionBodySchema,
		rateLimiterOptions: { numRequestsAllowed: 60, intervalTimeInMS: 60000 },
		response: responses,
	},
	async function action() {
		return answer(await sendFederatedReaction(this.bodyParams.callId, this.user, this.bodyParams.emoji));
	},
);
