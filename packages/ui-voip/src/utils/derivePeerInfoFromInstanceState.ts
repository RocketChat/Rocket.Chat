import type { AnyMediaCallData } from '@rocket.chat/media-signaling';

import type { UnknownPeerInfo } from '../context/index.js';
import { derivePeerInfoFromInstanceContact } from './derivePeerInfoFromInstanceContact.js';

export const derivePeerInfoFromInstanceState = (callState: AnyMediaCallData) => {
	if (!callState.confirmed) {
		return {
			type: 'unknown',
			displayName: callState.title,
		} as UnknownPeerInfo;
	}

	return derivePeerInfoFromInstanceContact(callState.remoteParticipant.contact);
};
