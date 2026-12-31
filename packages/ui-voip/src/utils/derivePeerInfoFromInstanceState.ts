import type { AnyMediaCallData } from '@rocket.chat/media-signaling';

import type { UnknownPeerInfo } from '../context';
import { derivePeerInfoFromInstanceContact } from './derivePeerInfoFromInstanceContact';

export const derivePeerInfoFromInstanceState = (callState: AnyMediaCallData) => {
	if (!callState.confirmed) {
		return {
			type: 'unknown',
			displayName: callState.title,
		} as UnknownPeerInfo;
	}

	return derivePeerInfoFromInstanceContact(callState.remoteParticipant.contact);
};
