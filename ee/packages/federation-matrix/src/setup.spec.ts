import { federationSDK } from '@rocket.chat/federation-sdk';

import { getMatrixRTCProfile, isMatrixRTCEnabled } from './matrixrtc/config';
import { configureFederationMatrixSettings } from './setup';

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		setConfig: jest.fn(),
		registerAppService: jest.fn(),
		unregisterAppService: jest.fn(),
	},
	init: jest.fn(),
}));

jest.mock('./events', () => ({ registerEvents: jest.fn() }));

jest.mock('./matrixrtc/inbound', () => ({ scheduleRTCSessionsRebuild: jest.fn() }));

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
	matrixRTCProfile: 'compatibility',
	...overrides,
});

const sdkConfig = () => sdk.setConfig.mock.calls[0][0];

describe('configureFederationMatrixSettings', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	describe("the SDK's sticky events", () => {
		it.each(['compatibility', 'matrix_2_0'])('are on with calls in federated rooms, in the %s profile', async (matrixRTCProfile) => {
			await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true, matrixRTCProfile }));

			expect(sdkConfig()).toMatchObject({ enableStickyEvents: true });
			expect(isMatrixRTCEnabled()).toBe(true);
			expect(getMatrixRTCProfile()).toBe(matrixRTCProfile);
		});

		it('are off without calls in federated rooms', async () => {
			await configureFederationMatrixSettings(settings({ matrixRTCEnabled: false, matrixRTCProfile: 'matrix_2_0' }));

			expect(sdkConfig()).toMatchObject({ enableStickyEvents: false });
			expect(isMatrixRTCEnabled()).toBe(false);
		});

		it('follow the setting each time it changes', async () => {
			await configureFederationMatrixSettings(settings({ matrixRTCEnabled: true }));
			await configureFederationMatrixSettings(settings({ matrixRTCEnabled: false }));

			expect(sdk.setConfig.mock.calls.map(([config]) => config.enableStickyEvents)).toEqual([true, false]);
		});
	});

	it('configures nothing for an invalid domain', async () => {
		await expect(configureFederationMatrixSettings(settings({ domain: 'RC.example.com', matrixRTCEnabled: true }))).rejects.toThrow(
			'Invalid Federation domain',
		);

		expect(sdk.setConfig).not.toHaveBeenCalled();
	});
});
