import { hashLoginToken } from '@rocket.chat/account-utils';
import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection } from '@rocket.chat/core-typings';
import { TwoFactorChallenges } from '@rocket.chat/models';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateInternalErrorResponse,
	isTwoFactorChallengesSendEmailCodeParamsPOST,
	isTwoFactorChallengesVerifyChallengeParamsPOST,
} from '@rocket.chat/rest-typings';

import { getUserForCheck, rememberAuthorizationByToken } from '../../lib/2fa/code';
import { issueLoginToken } from '../../lib/auth/issueLoginToken';
import { emailCheckForOAuth, getTwoFAMethodForOAuth } from '../../lib/oauth/twoFactorAuth';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { generateConnection } from '../ApiClass';

const challengeRateLimit = { intervalTimeInMS: 60000, numRequestsAllowed: 5 };
const challengeErrors = { 400: validateBadRequestErrorResponse, 429: validateInternalErrorResponse };
const emailCodeResponse = ajv.compile<void>({
	type: 'object',
	properties: { success: { const: true } },
	required: ['success'],
	additionalProperties: false,
});
const verifyChallengeResponse = ajv.compile<{ loginToken: string; userId: string }>({
	type: 'object',
	properties: { success: { const: true }, loginToken: { type: 'string' }, userId: { type: 'string' } },
	required: ['success', 'loginToken', 'userId'],
	additionalProperties: false,
});

const challengeEndpoints = API.v1
	.post(
		'twoFactorChallenges.sendEmailCode',
		{
			summary: 'Send Two-Factor Challenge Email Code',
			tags: ['Two-Factor Authentication'],
			description: `Sends a new email code for an OAuth two-factor authentication challenge.

This endpoint does not require authentication. The challenge must exist, must not be expired, and must use the \`email\` method. Requests are limited to 5 per minute per caller.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.7.0   | Added       |`,
			examples: {
				body: {
					'Send email code': {
						value: {
							challengeId: '8f4c2d1e9a7b6c5d3e2f1a0b',
						},
					},
				},
				response: {
					400: {
						'Missing challengeId': {
							value: {
								success: false,
								error: 'challengeId is required',
								errorType: 'error-parameter-required',
							},
						},
						'Challenge not found': {
							value: {
								success: false,
								error: 'challenge not found',
								errorType: 'error-challenge-not-found',
							},
						},
						'Challenge expired': {
							value: {
								success: false,
								error: 'challenge expired',
								errorType: 'error-challenge-expired',
							},
						},
						'Invalid challenge method': {
							value: {
								success: false,
								error: 'invalid challenge method',
								errorType: 'error-invalid-challenge-method',
							},
						},
						'User not found': {
							value: {
								success: false,
								error: 'user not found',
								errorType: 'error-user-not-found',
							},
						},
					},
				},
			},
			body: isTwoFactorChallengesSendEmailCodeParamsPOST,
			rateLimiterOptions: challengeRateLimit,
			response: { 200: emailCodeResponse, ...challengeErrors },
		},
		async function action() {
			const { challengeId } = this.bodyParams;

			if (!challengeId) {
				throw new ClientSafeError('error-parameter-required', 'challengeId is required');
			}

			const challenge = await TwoFactorChallenges.findOneByPendingChallengeId(challengeId);

			if (!challenge) {
				throw new ClientSafeError('error-challenge-not-found', 'challenge not found');
			}

			if (challenge.expireAt && challenge.expireAt < new Date()) {
				throw new ClientSafeError('error-challenge-expired', 'challenge expired');
			}

			if (challenge.method !== 'email') {
				throw new ClientSafeError('error-invalid-challenge-method', 'invalid challenge method');
			}

			const { userId } = challenge;

			const user = await getUserForCheck(userId);

			if (!user) {
				throw new ClientSafeError('error-user-not-found', 'user not found');
			}

			await emailCheckForOAuth.sendEmailCode(user);

			return API.v1.success();
		},
	)
	.post(
		'twoFactorChallenges.verifyChallenge',
		{
			summary: 'Verify Two-Factor Challenge',
			tags: ['Two-Factor Authentication'],
			description: `Verifies the email or TOTP code for an OAuth two-factor authentication challenge and returns the \`loginToken\` and \`userId\`.

This endpoint does not require authentication. Requests are limited to 5 per minute per caller. The challenge is removed when the maximum number of failed attempts is reached.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.7.0   | Added       |`,
			examples: {
				body: {
					'Verify challenge': {
						value: {
							challengeId: '8f4c2d1e9a7b6c5d3e2f1a0b',
							code: '482913',
						},
					},
				},
				response: {
					200: {
						'Verification successful': {
							value: {
								loginToken: 'exampleLoginTokenString123',
								userId: 'aobEdbYhXfu5hkeqG',
								success: true,
							},
						},
					},
					400: {
						'Missing parameters': {
							value: {
								success: false,
								error: 'challengeId and code are required',
								errorType: 'error-parameter-required',
							},
						},
						'Invalid code': {
							value: {
								success: false,
								error: 'Invalid code',
								errorType: 'error-invalid-code',
							},
						},
						'Challenge not found': {
							value: {
								success: false,
								error: 'challenge not found',
								errorType: 'error-challenge-not-found',
							},
						},
						'Challenge expired': {
							value: {
								success: false,
								error: 'challenge expired',
								errorType: 'error-challenge-expired',
							},
						},
						'User not found': {
							value: {
								success: false,
								error: 'user not found',
								errorType: 'error-user-not-found',
							},
						},
						'Max attempts reached': {
							value: {
								success: false,
								error: 'TOTP Maximun Failed Attempts Reached',
								errorType: 'totp-max-attempts',
							},
						},
					},
				},
			},
			body: isTwoFactorChallengesVerifyChallengeParamsPOST,
			rateLimiterOptions: challengeRateLimit,
			response: { 200: verifyChallengeResponse, ...challengeErrors },
		},
		async function action() {
			const { challengeId, code } = this.bodyParams;

			if (!challengeId || !code) {
				throw new ClientSafeError('error-parameter-required', 'challengeId and code are required');
			}

			const challenge = await TwoFactorChallenges.findOneByPendingChallengeId(challengeId);

			if (!challenge || challenge.purpose === 'resend') {
				throw new ClientSafeError('error-challenge-not-found', 'challenge not found');
			}

			const { userId } = challenge;

			const user = await getUserForCheck(userId);

			if (!user) {
				throw new ClientSafeError('error-user-not-found', 'user not found');
			}

			const twoFAMethod = getTwoFAMethodForOAuth(challenge.method);

			const isCodeValid = await twoFAMethod.verifyEmailTwoFactorChallenge(user, challengeId, code);

			if (!isCodeValid) {
				const tooManyAttempts = await twoFAMethod.maxFaildedAttemtpsReached(user);
				if (tooManyAttempts) {
					await TwoFactorChallenges.removeByPendingChallengeId(challengeId);
					throw new ClientSafeError('totp-max-attempts', 'TOTP Maximun Failed Attempts Reached');
				}
				return API.v1.failure('error-invalid-code', 'Invalid code');
			}

			const stampedToken = await issueLoginToken(user._id);

			const hashedToken = hashLoginToken(stampedToken.token);

			const connection = {
				...generateConnection(this.requestIp as string, this.request.headers),
				token: hashedToken,
			} as unknown as IMethodConnection;

			// remember the 2FA authorization for the next requests
			await rememberAuthorizationByToken(hashedToken, user._id, connection);

			return API.v1.success({
				loginToken: stampedToken.token,
				userId: user._id,
			});
		},
	);
type ChallengeEndpoints = ExtractRoutesFromAPI<typeof challengeEndpoints>;
declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends ChallengeEndpoints {}
}
