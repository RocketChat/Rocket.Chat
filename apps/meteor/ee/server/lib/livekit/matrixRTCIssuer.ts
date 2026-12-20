import type { IMatrixRTCLiveKitIssuer } from '@rocket.chat/federation-matrix';
import { MATRIXRTC_TOKEN_SERVICE_PATH } from '@rocket.chat/federation-matrix';

import { settings } from '../../../../server/settings';
import { getLiveKitConfig, isLiveKitFullyConfigured } from './config';
import { FEDERATED_CALL_TOKEN_TTL_SECONDS } from './federatedCallTokens';
import { deleteLiveKitRoom } from './rooms';
import type { VideoGrant } from './token';
import { createLiveKitAccessToken } from './token';

const grantFor = (roomName: string, canPublish: boolean, hidden = false): VideoGrant => ({
	roomJoin: true,
	room: roomName,
	canSubscribe: true,
	canPublish,
	canPublishData: canPublish,
	// MSC4195 recommends that watchers from other homeservers cannot rename themselves either.
	...(!canPublish && { canUpdateOwnMetadata: false }),
	...(hidden && { hidden: true }),
});

/** This server's LiveKit, as federated calls reach it: its SFU, its token service and the tokens for it. */
export const matrixRTCLiveKitIssuer: IMatrixRTCLiveKitIssuer = {
	getOwnTransport() {
		if (!isLiveKitFullyConfigured()) {
			return undefined;
		}

		const siteUrl = (settings.get<string>('Site_Url') || '').trim().replace(/\/+$/, '');

		return { url: getLiveKitConfig().url, serviceUrl: `${siteUrl}${MATRIXRTC_TOKEN_SERVICE_PATH}` };
	},

	mintToken({ roomName, identity, name, canPublish, hidden }) {
		return createLiveKitAccessToken({
			identity,
			name,
			ttlSeconds: FEDERATED_CALL_TOKEN_TTL_SECONDS,
			grant: grantFor(roomName, canPublish, hidden),
		});
	},

	closeRoom(roomName) {
		return deleteLiveKitRoom(roomName);
	},
};
