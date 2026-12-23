import { ClientSafeError } from '@rocket.chat/core-services';

import { settings } from '../../settings';
import { prepareCreateRoomCallback } from '../callbacks/beforeCreateRoomCallback';

prepareCreateRoomCallback.add(({ type, extraData }) => {
	const xmppFederated = 'xmppFederated' in extraData && extraData.xmppFederated;
	if (extraData.federated) {
		if (extraData.encrypted && !extraData.federation?.mrid) {
			if (
				type !== 'p' ||
				xmppFederated ||
				extraData.xmppFederation ||
				!settings.get<boolean>('Federation_Service_Enabled') ||
				!settings.get<boolean>('Federation_Service_Join_Encrypted_Rooms')
			) {
				throw new ClientSafeError('error-not-allowed', 'Encrypted Matrix channels require private rooms and encrypted federation.');
			}

			// A new room requests Megolm before it has a Matrix ID or origin.
			extraData.federation = {
				version: 1,
				encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
			} as typeof extraData.federation;
		}
		extraData.encrypted = false;
		return;
	}

	if (!settings.get<boolean>('E2E_Enable') || xmppFederated) {
		return;
	}

	if (
		(type === 'd' && settings.get<boolean>('E2E_Enabled_Default_DirectRooms')) ||
		(type === 'p' && settings.get<boolean>('E2E_Enabled_Default_PrivateRooms'))
	) {
		extraData.encrypted = extraData.encrypted ?? true;
	}
	if (type === 'p' && settings.get<boolean>('E2E_Force_Encryption_For_Private_Rooms')) {
		if (extraData.encrypted === false) {
			throw new ClientSafeError('error-encrypted-private-rooms-enforced', 'Workspace policy requires all private rooms to be encrypted.');
		}
		extraData.encrypted = true;
	}
});
