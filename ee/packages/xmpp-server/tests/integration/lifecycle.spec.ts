import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

import { mockModel } from '@rocket.chat/models/testing';

import { ConnectionFailedError } from '../../src/errors';
import { XMPPServerService } from '../../src/service/XMPPServerService';
import { XMPPServer } from '../../src/XMPPServer';

const settings = new Map<string, unknown>();
const hasModule = jest.fn<Promise<boolean>, [string]>();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent = jest.fn();
	},
	License: { hasModule: (module: string) => hasModule(module) },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn() },
	Message: {},
	Room: {},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

jest.setTimeout(30000);

const freePort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const probe = net.createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as net.AddressInfo;
			probe.close(() => resolve(port));
		});
	});

const waitFor = async (check: () => boolean, timeoutMs = 15000): Promise<void> => {
	const started = Date.now();
	while (!check()) {
		if (Date.now() - started > timeoutMs) {
			throw new Error('Timed out');
		}
		await sleep(25);
	}
};

const holdSecondLicenseRead = (): ((granted: boolean) => void) => {
	let finish: (granted: boolean) => void = () => undefined;
	hasModule.mockResolvedValueOnce(false).mockReturnValueOnce(
		new Promise((resolve) => {
			finish = resolve;
		}),
	);
	return (granted) => finish(granted);
};

const startSilentPeer = async (): Promise<{ port: number; connections: net.Socket[]; close: () => void }> => {
	const connections: net.Socket[] = [];
	const peer = net.createServer((socket) => connections.push(socket));
	await new Promise<void>((resolve) => peer.listen(0, '127.0.0.1', resolve));
	const { port } = peer.address() as net.AddressInfo;
	return {
		port,
		connections,
		close: () => {
			connections.forEach((socket) => socket.destroy());
			peer.close();
		},
	};
};

const mockRemoteRoomWithTwoMembers = (): void => {
	const room = { _id: 'remote-room', xmppFederation: { role: 'remote-muc', muc: 'room@muc.remote.example' } };
	mockModel('Rooms', {
		findByXMPPRole: (role: string) => ({ toArray: async () => (role === 'remote-muc' ? [room] : []) }),
		findOneById: async () => room,
	});
	mockModel('Subscriptions', { findByRoomId: () => ({ toArray: async () => [{ u: { _id: 'alice' } }, { u: { _id: 'bob' } }] }) });
	mockModel('Users', { findOneById: async (_id: string) => ({ _id, username: _id }) });
};

const warningsOf = (service: XMPPServerService): jest.Mock => (service as unknown as { logger: { warn: jest.Mock } }).logger.warn;

const licenseModuleHandlerOf = (service: XMPPServerService): ((event: { module: string }) => Promise<void>) =>
	(service as unknown as { onEvent: jest.Mock }).onEvent.mock.calls.find(([event]) => event === 'license.module')[1];

const settingChangeHandlerOf = (service: XMPPServerService): ((event: { setting: { _id: string } }) => Promise<void>) =>
	(service as unknown as { onEvent: jest.Mock }).onEvent.mock.calls.find(([event]) => event === 'watch.settings')[1];

describe('XMPPServerService lifecycle', () => {
	let service: XMPPServerService;

	beforeEach(async () => {
		mockModel('Rooms', { findByXMPPRole: () => ({ toArray: async () => [] }) });
		settings.set('XMPP_Server_Domain', 'a.localhost');
		settings.set('XMPP_Server_Port', await freePort());
		settings.delete('XMPP_Server_Domain_Allow_List');
		hasModule.mockReset();
		service = new XMPPServerService();
	});

	afterEach(async () => {
		await service.stopped();
		jest.restoreAllMocks();
	});

	it('starts once the license gains xmpp-federation, even when no license.module event arrives (configuration-and-lifecycle R14)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		hasModule.mockResolvedValue(false);

		await service.started();
		expect(service.isRunning()).toBe(false);

		hasModule.mockResolvedValue(true);
		await waitFor(() => service.isRunning());
	});

	it('does not start with the federation module alone (configuration-and-lifecycle R2)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		hasModule.mockImplementation(async (module) => module === 'federation');

		await service.started();

		expect(service.isRunning()).toBe(false);
	});

	it('follows license.module events for xmpp-federation, not for federation (configuration-and-lifecycle R5)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		let granted = true;
		hasModule.mockImplementation(async (module) => module === 'xmpp-federation' && granted);
		await service.started();
		expect(service.isRunning()).toBe(true);

		granted = false;
		await licenseModuleHandlerOf(service)({ module: 'federation' });
		expect(service.isRunning()).toBe(true);

		await licenseModuleHandlerOf(service)({ module: 'xmpp-federation' });
		expect(service.isRunning()).toBe(false);
	});

	it('starts when the settings show their licensed values only after the license.module event (configuration-and-lifecycle R14)', async () => {
		settings.set('XMPP_Server_Enabled', false);
		hasModule.mockResolvedValue(false);
		await service.started();

		hasModule.mockResolvedValue(true);
		await licenseModuleHandlerOf(service)({ module: 'xmpp-federation' });
		expect(service.isRunning()).toBe(false);

		settings.set('XMPP_Server_Enabled', true);
		await waitFor(() => service.isRunning());
	});

	describe('once the license stops granting the module without an event', () => {
		const LICENSE_CHECK_MS = 30_000;

		beforeEach(async () => {
			jest.useFakeTimers({
				doNotFake: [
					'Date',
					'hrtime',
					'nextTick',
					'performance',
					'queueMicrotask',
					'setImmediate',
					'clearImmediate',
					'setTimeout',
					'clearTimeout',
				],
			});
			settings.set('XMPP_Server_Enabled', true);
			hasModule.mockResolvedValue(true);
			await service.started();
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		const passLicenseCheck = async () => {
			jest.advanceTimersByTime(LICENSE_CHECK_MS);
			await sleep(200);
		};

		it('stops after two checks in a row (configuration-and-lifecycle R15)', async () => {
			hasModule.mockResolvedValue(false);

			await passLicenseCheck();
			expect(service.isRunning()).toBe(true);

			await passLicenseCheck();
			expect(service.isRunning()).toBe(false);
		});

		it('does not wait for a remote-room rejoin in progress to stop (configuration-and-lifecycle R15)', async () => {
			await service.stopped();
			const peer = await startSilentPeer();
			mockRemoteRoomWithTwoMembers();
			service = new XMPPServerService({ resolver: async () => [{ host: '127.0.0.1', port: peer.port }] });

			try {
				void service.started();
				await waitFor(() => peer.connections.length === 1);
				hasModule.mockResolvedValue(false);
				await passLicenseCheck();
				expect(service.isRunning()).toBe(true);

				await passLicenseCheck();
				expect(service.isRunning()).toBe(false);
				expect(peer.connections).toHaveLength(1);
			} finally {
				peer.close();
			}
		});

		it('keeps running when the license is back by the next check, as while Rocket.Chat restarts (configuration-and-lifecycle R15)', async () => {
			hasModule.mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(false);

			await passLicenseCheck();
			await passLicenseCheck();
			await passLicenseCheck();

			expect(service.isRunning()).toBe(true);
		});

		it('keeps running while the license cannot be read (configuration-and-lifecycle R15)', async () => {
			hasModule.mockResolvedValueOnce(new Error('method-not-available') as unknown as boolean);
			await passLicenseCheck();
			hasModule.mockRejectedValueOnce(new Error('license service unavailable'));
			await passLicenseCheck();

			expect(service.isRunning()).toBe(true);
		});
	});

	it('keeps reading after a failed read of the license (configuration-and-lifecycle R14)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		hasModule.mockRejectedValueOnce(new Error('license service unavailable')).mockResolvedValue(true);

		await service.started();
		expect(service.isRunning()).toBe(false);

		await waitFor(() => service.isRunning());
	});

	it('does not start once stopped during a read that finds the license (configuration-and-lifecycle R14)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		const finishRead = holdSecondLicenseRead();

		await service.started();
		await waitFor(() => hasModule.mock.calls.length === 2);
		const stopping = service.stopped();
		finishRead(true);
		await stopping;
		await sleep(1000);

		expect(service.isRunning()).toBe(false);
	});

	it('reacts to nothing once stopped during a read that finds no license (configuration-and-lifecycle R14)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		const finishRead = holdSecondLicenseRead();

		await service.started();
		await waitFor(() => hasModule.mock.calls.length === 2);
		const stopping = service.stopped();
		finishRead(false);
		await stopping;
		await sleep(2500);

		expect(hasModule).toHaveBeenCalledTimes(2);

		hasModule.mockResolvedValue(true);
		await settingChangeHandlerOf(service)({ setting: { _id: 'XMPP_Server_Enabled' } });

		expect(service.isRunning()).toBe(false);
	});

	it('does not read the license again while the feature is switched off (configuration-and-lifecycle R14)', async () => {
		settings.set('XMPP_Server_Enabled', false);
		hasModule.mockResolvedValue(false);

		await service.started();
		await sleep(2500);

		expect(hasModule).toHaveBeenCalledTimes(1);
		expect(service.isRunning()).toBe(false);
	});

	it('restarts the listener for new allow list entries, not for the same entries reordered or re-cased (configuration-and-lifecycle R6)', async () => {
		settings.set('XMPP_Server_Enabled', true);
		settings.set('XMPP_Server_Domain_Allow_List', 'b.tld, a.tld');
		hasModule.mockResolvedValue(true);
		const start = jest.spyOn(XMPPServer.prototype, 'start');
		const [, onSettingChanged] = (service as unknown as { onEvent: jest.Mock }).onEvent.mock.calls.find(
			([event]) => event === 'watch.settings',
		);
		const changeAllowList = async (value: string) => {
			settings.set('XMPP_Server_Domain_Allow_List', value);
			await onSettingChanged({ setting: { _id: 'XMPP_Server_Domain_Allow_List' } });
		};

		await service.started();
		await changeAllowList('A.tld,b.tld,a.tld');
		expect(start).toHaveBeenCalledTimes(1);

		await changeAllowList('a.tld');
		expect(start).toHaveBeenCalledTimes(2);
	});

	it('fails a remote-room rejoin still waiting for its connection when stopped (configuration-and-lifecycle R8)', async () => {
		const peer = await startSilentPeer();
		mockRemoteRoomWithTwoMembers();
		settings.set('XMPP_Server_Enabled', true);
		hasModule.mockResolvedValue(true);
		service = new XMPPServerService({ resolver: async () => [{ host: '127.0.0.1', port: peer.port }] });

		try {
			void service.started();
			await waitFor(() => peer.connections.length === 1);
			const stopRequestedAt = Date.now();
			await service.stopped();

			expect(Date.now() - stopRequestedAt).toBeLessThan(5000);
			expect(service.isRunning()).toBe(false);
			expect(peer.connections).toHaveLength(1);
			expect(warningsOf(service)).toHaveBeenCalledWith(
				expect.objectContaining({ msg: 'Failed to rejoin remote MUC', user: 'alice', err: expect.any(ConnectionFailedError) }),
			);
		} finally {
			peer.close();
		}
	});

	it('rejoins no remote room once stopped while the listener starts (configuration-and-lifecycle R8)', async () => {
		const peer = await startSilentPeer();
		mockRemoteRoomWithTwoMembers();
		settings.set('XMPP_Server_Enabled', true);
		hasModule.mockResolvedValue(true);
		service = new XMPPServerService({ resolver: async () => [{ host: '127.0.0.1', port: peer.port }] });
		const realStart = XMPPServer.prototype.start;
		let finishStart: () => void = () => undefined;
		const start = jest.spyOn(XMPPServer.prototype, 'start').mockImplementation(async function (this: XMPPServer) {
			await new Promise<void>((resolve) => {
				finishStart = resolve;
			});
			return realStart.call(this);
		});

		try {
			void service.started();
			await waitFor(() => start.mock.calls.length === 1);
			const stopRequestedAt = Date.now();
			const stopping = service.stopped();
			finishStart();
			await stopping;

			expect(Date.now() - stopRequestedAt).toBeLessThan(5000);
			expect(service.isRunning()).toBe(false);
			expect(peer.connections).toHaveLength(0);
		} finally {
			peer.close();
		}
	});
});
