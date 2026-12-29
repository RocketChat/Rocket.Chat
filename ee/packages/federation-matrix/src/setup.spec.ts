import { federationSDK } from '@rocket.chat/federation-sdk';

import { isMatrixRTCEnabled } from './matrixrtc/config.js';
import { scheduleRTCSessionsRebuild } from './matrixrtc/inbound.js';
import { configureFederationMatrixSettings, disableFederationMatrixRTC } from './setup.js';

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		setConfig: jest.fn(),
		registerAppService: jest.fn(),
		unregisterAppService: jest.fn(),
	},
	init: jest.fn(),
}));

jest.mock('./events/index.js', () => ({ registerEvents: jest.fn() }));

jest.mock('./matrixrtc/inbound.js', () => ({ scheduleRTCSessionsRebuild: jest.fn() }));

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockImplementation(() => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() })),
}));

const sdk = jest.mocked(federationSDK);

const settings = (overrides: Partial<Parameters<typeof configureFederationMatrixSettings>[0]> = {}) => ({
	instanceId: 'instance1',
	domain: 'rc.example.com',
	signingKey: 'key',
	signingAlgorithm: 'ed25519',
	signingVersion: '0',
	allowedEncryptedRooms: false,
	allowedNonPrivateRooms: false,
	processEDUTyping: true,
	processEDUPresence: true,
	processEDUReceipt: true,
	xmppEnabled: false,
	xmppBridgeURL: '',
	xmppBridgeHSToken: '',
	xmppBridgeASToken: '',
	matrixRTCEnabled: false,
	...overrides,
});

const sdkConfig = () => sdk.setConfig.mock.calls[0][0];

describe('configureFederationMatrixSettings', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		disableFederationMatrixRTC();
	});

	it.each([true, false])('turns calls in federated rooms on or off with the setting (%s)', async (matrixRTCEnabled) => {
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled }));

		expect(isMatrixRTCEnabled()).toBe(matrixRTCEnabled);
	});

	it("leaves the SDK's sticky events off: calls announce, ring and decline with room state and plain events", async () => {
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true }));

		expect(sdkConfig()).not.toHaveProperty('enableStickyEvents');
	});

	it('catches up on rooms with calls each time calls come on, not each time a setting changes', async () => {
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true }));
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true, processEDUTyping: false }));
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: false }));
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true }));

		expect(scheduleRTCSessionsRebuild).toHaveBeenCalledTimes(2);
	});

	it('turns calls off when federation goes off', async () => {
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true }));

		disableFederationMatrixRTC();

		expect(isMatrixRTCEnabled()).toBe(false);
	});

	it('configures nothing for an invalid domain, and turns calls off', async () => {
		await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true }));
		jest.clearAllMocks();

		await expect(configureFederationMatrixSettings(settings({ domain: 'RC.example.com', matrixRTCEnabled: true }))).rejects.toThrow(
			'Invalid Federation domain',
		);

		expect(sdk.setConfig).not.toHaveBeenCalled();
		expect(isMatrixRTCEnabled()).toBe(false);
	});
});
