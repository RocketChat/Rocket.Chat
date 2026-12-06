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
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { generateConnection } from '../ApiClass';
import { API } from '../api';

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
			body: isTwoFactorChallengesSendEmailCodeParamsPOST,
			rateLimitBeforeBodyValidation: true,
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
			body: isTwoFactorChallengesVerifyChallengeParamsPOST,
			rateLimitBeforeBodyValidation: true,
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
