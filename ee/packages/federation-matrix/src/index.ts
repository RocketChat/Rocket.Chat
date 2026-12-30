import 'reflect-metadata';

export { validateFederatedUsername } from './helpers/validateFederatedUsername';

export { isReservedByExclusiveBridge } from './helpers/isReservedByExclusiveBridge';

export { FederationMatrix } from './FederationMatrix';

export { syncRoomEncryption } from './events/room';

export { EventRejectedError, federationSDK, generateEd25519RandomSecretKey, roomIdSchema } from '@rocket.chat/federation-sdk';

export { getFederationRoutes } from './api/routes';

export { setupFederationMatrix, configureFederationMatrixSettings, disableFederationMatrixRTC } from './setup';

export { MATRIXRTC_ROOM_CALL_SLOT_ID, MATRIXRTC_TOKEN_SERVICE_PATH, liveKitRoomAliasFor, setMatrixRTCLiveKitIssuer } from './matrixrtc';
export type { IMatrixRTCLiveKitIssuer } from './matrixrtc';
