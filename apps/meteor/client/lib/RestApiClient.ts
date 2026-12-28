/* oxlint-disable react-hooks/rules-of-hooks */
import { RestClient, RestClientError } from '@rocket.chat/api-client';

import { invokeTwoFactorModal } from './2fa/process2faReturn';
import { baseURI } from './baseURI';
import { clearStoredCredentials } from './sdk/ddpSdk';
import { STORAGE_KEYS, getStoredItem } from './sdk/storage';

class RestApiClient extends RestClient {
	override getCredentials():
		| {
				'X-User-Id': string;
				'X-Auth-Token': string;
		  }
		| undefined {
		const [uid, token] = [getStoredItem(STORAGE_KEYS.USER_ID), getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)];

		if (!uid || !token) {
			return;
		}
		return {
			'X-User-Id': uid,
			'X-Auth-Token': token,
		};
	}
}

export const APIClient = new RestApiClient({
	baseUrl: baseURI.replace(/\/$/, ''),
});

APIClient.handleTwoFactorChallenge(invokeTwoFactorModal);

// Hands a failed request to its caller with the body already read, next to the response it came in.
APIClient.use(async (request, next) => {
	try {
		return await next(...request);
	} catch (error) {
		if (error instanceof Response) {
			throw new RestClientError(error, await error.clone().json());
		}

		throw error;
	}
});

/**
 * A 401 means the request reached an authRequired route without a session the server recognizes.
 * That is only evidence of an expired session when the request was an action the user just took:
 * boot-time reads (OmnichannelProvider's livechat/config/routing, custom-sounds.list) fire before
 * the session is established and answer 401 with the same message, and clearing on those logs out
 * a session that is coming up. Restricting the wipe to mutations mirrors the DDP path this replaced
 * — ddpOverREST only clears credentials for method calls, never for background fetches — so a
 * session that dies while idle is noticed on the user's next write, exactly as before.
 */
const isMutation = (method: string): boolean => method === 'POST' || method === 'PUT' || method === 'DELETE';

// The answer when the stored token no longer identifies a user; endpoints also answer 401 for their own reasons,
// such as a room the user can't access, and those say nothing about the session.
const SESSION_REJECTED = 'You must be logged in to do this.';

// REST routes answer it in `error`; the apps UI kit router answers it in `message` only.
const isSessionRejected = (body: unknown): boolean => {
	const { error, message } = (body ?? {}) as { error?: unknown; message?: unknown };
	return error === SESSION_REJECTED || message === SESSION_REJECTED;
};

APIClient.use(async (request, next) => {
	const [, method] = request;
	const tokenAtSend = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);

	try {
		return await next(...request);
	} catch (error) {
		// Never 403 (authenticated but lacking permission) — that must not log the user out.
		// The token comparison keeps a request that was in flight across a re-login from
		// evicting the session it does not belong to.
		if (
			error instanceof RestClientError &&
			error.status === 401 &&
			isSessionRejected(error.body) &&
			isMutation(method) &&
			tokenAtSend &&
			tokenAtSend === getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)
		) {
			clearStoredCredentials();
		}

		throw error;
	}
});
