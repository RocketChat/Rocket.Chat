import { FederationMatrix } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';

import type { FederatedCallError } from './federatedCall';
import { loadFederatedCall } from './federatedCall';

const logger = new Logger('VideoConference/FederatedToken');

export type FederatedToken = { serverUrl: string; token: string };

export type FederatedTokenError = FederatedCallError | 'error-videoconf-federated-token-failed';

export type FederatedTokenResult = { token: FederatedToken } | { error: FederatedTokenError };

/**
 * A token for a member of a federated call to watch, on another homeserver's SFU, the members that homeserver hosts:
 * those whose roster entry names `serverName` and `transport`.
 */
export async function getFederatedToken(callId: string, user: IUser, serverName: string, transport: string): Promise<FederatedTokenResult> {
	const loaded = await loadFederatedCall(callId, user);
	if ('error' in loaded) {
		return loaded;
	}
	const { call } = loaded;

	try {
		return { token: await FederationMatrix.getRemoteLiveKitToken(call, user, serverName, transport) };
	} catch (err) {
		logger.error({ msg: "Failed to get a token for another homeserver's SFU", callId, serverName, transport, err });
		return { error: 'error-videoconf-federated-token-failed' };
	}
}
