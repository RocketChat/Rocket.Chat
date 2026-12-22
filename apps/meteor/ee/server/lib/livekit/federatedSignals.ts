import { FederationMatrix } from '@rocket.chat/core-services';
import type { IUser, IVideoConference } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';

import type { FederatedCallError } from './federatedCall';
import { loadFederatedCall } from './federatedCall';

const logger = new Logger('VideoConference/FederatedSignals');

export type FederatedSignalError = FederatedCallError | 'error-videoconf-federated-signal-failed';

export type FederatedSignalResult = { sent: true } | { error: FederatedSignalError };

/**
 * Tells the members of other servers in a federated call something one of this server's members did in it. The
 * members of this server learn it over the call itself, so nothing is sent outside a federated call.
 */
async function signal(
	callId: string,
	user: IUser,
	what: string,
	send: (call: IVideoConference) => Promise<void>,
): Promise<FederatedSignalResult> {
	const loaded = await loadFederatedCall(callId, user);
	if ('error' in loaded) {
		return loaded;
	}
	const { call } = loaded;

	try {
		await send(call);
		return { sent: true };
	} catch (err) {
		logger.error({ msg: `Failed to tell other homeservers about a ${what}`, callId, err });
		return { error: 'error-videoconf-federated-signal-failed' };
	}
}

export const sendFederatedHand = (callId: string, user: IUser, raised: boolean): Promise<FederatedSignalResult> =>
	signal(callId, user, raised ? 'raised hand' : 'lowered hand', (call) => FederationMatrix.sendRTCHand(call, user, raised));

export const sendFederatedReaction = (callId: string, user: IUser, emoji: string): Promise<FederatedSignalResult> =>
	signal(callId, user, 'reaction', (call) => FederationMatrix.sendRTCReaction(call, user, emoji));
