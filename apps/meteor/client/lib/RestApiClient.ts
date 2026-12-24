/* oxlint-disable react-hooks/rules-of-hooks */
import { RestClient } from '@rocket.chat/api-client';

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

/**
 * The original rest api code throws the Response object, which is very useful
 * for the client sometimes, if the developer wants to access more information about the error
 * unfortunately/fortunately Rocket.Chat expects an error object (from Response.json()
 * This middleware will throw the error object instead.
 * */

/**
 * A 401 ends the session only when the request was an action of the user: a mutation, opening a room or
 * searching messages. Reads at boot (custom-sounds.list, livechat/config/routing) can answer the same 401
 * before the session is established, and ending it on those logs out a session that is coming up.
 */
const isMutation = (method: string): boolean => method === 'POST' || method === 'PUT' || method === 'DELETE';

const USER_ACTION_READS = ['/v1/chat.getSearchProvider', '/v1/chat.search', '/v1/rooms.getByTypeAndName'];

const isUserAction = (endpoint: string, method: string): boolean =>
	isMutation(method) || USER_ACTION_READS.includes(endpoint.split('?')[0]);

// The answer when the stored token no longer identifies a user; endpoints also answer 401 for their own reasons,
// such as a room the user can't access, and those say nothing about the session.
const SESSION_REJECTED = 'You must be logged in to do this.';

// REST routes answer it in `error`; the apps UI kit router answers it in `message` only.
const isSessionRejected = (body: unknown): boolean => {
	const { error, message } = (body ?? {}) as { error?: unknown; message?: unknown };
	return error === SESSION_REJECTED || message === SESSION_REJECTED;
};

APIClient.use(async (request, next) => {
	const [endpoint, method] = request;
	const tokenAtSend = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);

	try {
		return await next(...request);
	} catch (error) {
		if (error instanceof Response) {
			const e = await error.json();
			// Never 403 (authenticated but lacking permission) — that must not log the user out.
			// The token comparison keeps a request that was in flight across a re-login from
			// evicting the session it does not belong to.
			if (
				error.status === 401 &&
				isSessionRejected(e) &&
				isUserAction(endpoint, method) &&
				tokenAtSend &&
				tokenAtSend === getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)
			) {
				clearStoredCredentials();
			}
			throw e;
		}

		throw error;
	}
});
