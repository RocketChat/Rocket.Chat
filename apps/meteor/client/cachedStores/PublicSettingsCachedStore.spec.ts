import type { ISetting } from '@rocket.chat/core-typings';

import { PublicSettings } from '../stores';
import { PublicSettingsCachedStore } from './PublicSettingsCachedStore';

const mockCall = jest.fn();
const mockStop = jest.fn();

jest.mock('localforage', () => ({
	config: jest.fn(),
	getItem: jest.fn().mockResolvedValue(null),
	setItem: jest.fn().mockResolvedValue(undefined),
	removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/SDKClient', () => ({
	sdk: {
		call: (...args: unknown[]) => mockCall(...args),
		stream: jest.fn(() => ({ stop: () => mockStop() })),
	},
}));

jest.mock('../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({
		connection: { status: 'connected', on: jest.fn(() => () => undefined) },
		account: { onLogin: jest.fn(() => () => undefined), onLogout: jest.fn(() => () => undefined) },
	}),
}));

const announceLicenseChange = () => {
	const { sdk } = jest.requireMock('../lib/SDKClient');
	const [, , listener] = sdk.stream.mock.calls.find(([, [key]]: [string, string[]]) => key === 'license');
	listener();
};

describe('PublicSettingsCachedStore (configuration-and-lifecycle R16)', () => {
	const licensed = (value: boolean) => ({ _id: 'XMPP_Server_Enabled', value, enterprise: true }) as ISetting;

	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('takes the values of licensed settings again when the license changes', async () => {
		mockCall.mockImplementation(async (_method: string, updatedSince?: Date) =>
			updatedSince ? { update: [licensed(true)], remove: [] } : [licensed(false)],
		);
		await PublicSettingsCachedStore.init();
		expect(PublicSettings.useStore.getState().get('XMPP_Server_Enabled')?.value).toBe(false);

		announceLicenseChange();
		await jest.advanceTimersByTimeAsync(5000);

		expect(PublicSettings.useStore.getState().get('XMPP_Server_Enabled')?.value).toBe(true);
	});

	it('stops listening to both settings and license changes when released', async () => {
		await PublicSettingsCachedStore.init();
		mockStop.mockClear();

		await PublicSettingsCachedStore.release();

		expect(mockStop).toHaveBeenCalledTimes(2);
	});
});
