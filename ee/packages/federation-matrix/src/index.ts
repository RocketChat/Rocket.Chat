import 'reflect-metadata';

export { validateFederatedUsername } from './helpers/validateFederatedUsername';

export { isReservedByExclusiveBridge } from './helpers/isReservedByExclusiveBridge';

export { FederationMatrix } from './FederationMatrix';

export { generateEd25519RandomSecretKey } from '@rocket.chat/federation-sdk';

export { getFederationRoutes } from './api/routes';

export { setupFederationMatrix, configureFederationMatrixSettings, disableFederationMatrixRTC } from './setup';

export {
	MATRIXRTC_PROFILES,
	MATRIXRTC_ROOM_CALL_SLOT_ID,
	MATRIXRTC_TOKEN_SERVICE_PATH,
	liveKitRoomAliasFor,
	setMatrixRTCLiveKitIssuer,
} from './matrixrtc';
export type { IMatrixRTCLiveKitIssuer, MatrixRTCProfile } from './matrixrtc';
