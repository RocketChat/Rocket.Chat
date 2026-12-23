import 'reflect-metadata';

export { validateFederatedUsername } from './helpers/validateFederatedUsername.js';

export { isReservedByExclusiveBridge } from './helpers/isReservedByExclusiveBridge.js';

export { FederationMatrix } from './FederationMatrix.js';

export { generateEd25519RandomSecretKey } from '@rocket.chat/federation-sdk';

export { getFederationRoutes } from './api/routes.js';

export { setupFederationMatrix, configureFederationMatrixSettings, disableFederationMatrixRTC } from './setup.js';

export {
	MATRIXRTC_ROOM_CALL_SLOT_ID,
	MATRIXRTC_TOKEN_SERVICE_PATH,
	liveKitRoomAliasFor,
	setMatrixRTCLiveKitIssuer,
} from './matrixrtc/index.js';
export type { IMatrixRTCLiveKitIssuer } from './matrixrtc/index.js';
