import { federationSDK, init } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';

import { registerEvents } from './events';
import { configureMatrixRTC, getMatrixRTCProfile, isMatrixRTCEnabled } from './matrixrtc/config';
import { scheduleRTCSessionsRebuild } from './matrixrtc/inbound';
import { allowsPrivateTokenServices } from './matrixrtc/tokens/outbound';

const logger = new Logger('FederationSetup');

function validateDomain(domain: string): boolean {
	const value = domain.trim();

	if (!value) {
		logger.error('The Federation domain is not set');
		return false;
	}

	if (value.toLowerCase() !== value) {
		logger.error({ msg: 'The Federation domain cannot have uppercase letters', domain: value });
		return false;
	}

	try {
		const valid = new URL(`https://${value}`).hostname === value;

		if (!valid) {
			throw new Error();
		}
	} catch {
		logger.error({ msg: 'The configured Federation domain is not valid', domain: value });
		return false;
	}

	return true;
}

/** Without federation there are no calls in federated rooms, whatever their own setting says. */
export function disableFederationMatrixRTC(): void {
	configureMatrixRTC({ enabled: false, profile: getMatrixRTCProfile() });
}

export async function configureFederationMatrixSettings(settings: {
	instanceId: string;
	domain: string;
	signingKey: string;
	signingAlgorithm: string;
	signingVersion: string;
	allowedEncryptedRooms: boolean;
	allowedNonPrivateRooms: boolean;
	processEDUTyping: boolean;
	processEDUPresence: boolean;
	processEDUReceipt: boolean;
	xmppEnabled: boolean;
	xmppBridgeURL: string;
	xmppBridgeHSToken: string;
	xmppBridgeASToken: string;
	matrixRTCEnabled: boolean;
	matrixRTCProfile: string;
}) {
	const {
		instanceId,
		domain: serverName,
		signingKey,
		signingAlgorithm: signingAlg,
		signingVersion,
		allowedEncryptedRooms,
		allowedNonPrivateRooms,
		processEDUTyping,
		processEDUPresence,
		processEDUReceipt,
		xmppEnabled,
		xmppBridgeURL,
		xmppBridgeHSToken,
		xmppBridgeASToken,
		matrixRTCEnabled,
		matrixRTCProfile,
	} = settings;

	if (!validateDomain(serverName)) {
		disableFederationMatrixRTC();
		throw new Error('Invalid Federation domain');
	}

	federationSDK.setConfig({
		instanceId,
		serverName,
		keyRefreshInterval: Number.parseInt(process.env.MATRIX_KEY_REFRESH_INTERVAL || '60', 10),
		matrixDomain: serverName,
		version: process.env.SERVER_VERSION || '1.0',
		port: Number.parseInt(process.env.SERVER_PORT || '8080', 10),
		signingKey: `${signingAlg} ${signingVersion} ${signingKey}`,
		signingKeyPath: '', // TODO remove
		media: {
			maxFileSize: Number.parseInt(process.env.MEDIA_MAX_FILE_SIZE || '100', 10) * 1024 * 1024,
			allowedMimeTypes: process.env.MEDIA_ALLOWED_MIME_TYPES?.split(',') || [
				'image/jpeg',
				'image/png',
				'image/gif',
				'image/webp',
				'text/plain',
				'application/pdf',
				'video/mp4',
				'audio/mpeg',
				'audio/ogg',
			],
			enableThumbnails: process.env.MEDIA_ENABLE_THUMBNAILS !== 'true',
			rateLimits: {
				uploadPerMinute: Number.parseInt(process.env.MEDIA_UPLOAD_RATE_LIMIT || '10', 10),
				downloadPerMinute: Number.parseInt(process.env.MEDIA_DOWNLOAD_RATE_LIMIT || '60', 10),
			},
		},
		invite: {
			allowedEncryptedRooms,
			allowedNonPrivateRooms,
		},
		edu: {
			processTyping: processEDUTyping,
			processPresence: processEDUPresence,
			processReceipt: processEDUReceipt,
		},
		// Every profile reads sticky memberships, and `matrix_2_0` sends its memberships, rings and declines sticky.
		enableStickyEvents: matrixRTCEnabled,
	});

	// What happened in rooms with calls while they were off was not read, so each time they come on it is caught up on.
	const wasEnabled = isMatrixRTCEnabled();
	configureMatrixRTC({ enabled: matrixRTCEnabled, profile: matrixRTCProfile });
	if (matrixRTCEnabled && !wasEnabled) {
		scheduleRTCSessionsRebuild();
		if (allowsPrivateTokenServices()) {
			logger.warn('MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES is set: other homeservers can point token requests at private addresses');
		}
	}

	if (xmppEnabled) {
		await federationSDK.registerAppService({
			_id: 'xmpp',
			url: xmppBridgeURL,
			asToken: xmppBridgeASToken,
			hsToken: xmppBridgeHSToken,
			senderLocalpart: 'xmpp',
			namespaces: {
				users: [{ regex: '@_xmpp_.*', exclusive: true }],
				aliases: [{ regex: '#_xmpp_.*', exclusive: true }],
				rooms: [],
			},
			protocols: ['xmpp'],
			rateLimited: false,
			receiveEphemeral: true,
		});
	} else {
		await federationSDK.unregisterAppService('xmpp');
	}
}

export async function setupFederationMatrix() {
	await init({
		dbConfig: {
			uri: process.env.MONGO_URL || 'mongodb://localhost:3001/meteor',
			poolSize: Number.parseInt(process.env.DATABASE_POOL_SIZE || '10', 10),
		},
	});

	registerEvents();
}
