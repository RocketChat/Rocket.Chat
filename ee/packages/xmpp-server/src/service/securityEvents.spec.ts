import type { Logger } from '@rocket.chat/logger';
import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';
import { PEER_REJECTED_BANNER_ID, PeerRejectionNotifier, recordSecurityEvent } from './securityEvents';

const banner = { create: jest.fn(), discardDismissal: jest.fn() };

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
	api: { broadcast: jest.fn() },
	Banner: {
		create: (...args: unknown[]) => banner.create(...args),
		discardDismissal: (...args: unknown[]) => banner.discardDismissal(...args),
	},
	Message: {},
	Room: {},
	Abac: {},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

const logger = { error: jest.fn() } as unknown as Logger;

describe('federation security events (fmn-spiral-6 accounting)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('keeps a security event in the audit log as the system (R1)', async () => {
		const createAuditServerEvent = jest.fn(async () => undefined);
		mockModel('ServerEvents', { createAuditServerEvent });

		await recordSecurityEvent(logger, 'xmpp.peer.rejected', {
			domain: 'remote.tld',
			direction: 'inbound',
			reason: 'untrusted-certificate',
			detail: undefined,
		});

		expect(createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.peer.rejected',
			{ domain: 'remote.tld', direction: 'inbound', reason: 'untrusted-certificate', detail: undefined },
			{ type: 'system', reason: 'xmpp-federation' },
		);
	});

	it('logs, and does not throw, when the audit log cannot be written (R1)', async () => {
		mockModel('ServerEvents', {
			createAuditServerEvent: async () => {
				throw new Error('down');
			},
		});

		await expect(
			recordSecurityEvent(logger, 'xmpp.link.closed', { domain: 'remote.tld', direction: 'outbound', outcome: 'failed', error: 'x' }),
		).resolves.toBeUndefined();
		expect(logger.error).toHaveBeenCalled();
	});

	it('tells administrators of a refused peer with a banner they see again even if they dismissed it (R2)', async () => {
		await new PeerRejectionNotifier(logger, () => 1_000).notify('remote.tld', 'name-mismatch');

		expect(banner.create).toHaveBeenCalledWith(
			expect.objectContaining({
				_id: PEER_REJECTED_BANNER_ID,
				roles: ['admin'],
				view: expect.objectContaining({
					blocks: [
						expect.objectContaining({
							text: expect.objectContaining({
								i18n: { key: 'XMPP_Peer_certificate_refused', args: { domain: 'remote.tld', reason: 'name-mismatch' } },
							}),
						}),
					],
				}),
			}),
		);
		expect(banner.discardDismissal).toHaveBeenCalledWith(PEER_REJECTED_BANNER_ID);
	});

	it('tells administrators of the same refusal at most once an hour (R2)', async () => {
		let now = 0;
		const notifier = new PeerRejectionNotifier(logger, () => now);

		await notifier.notify('remote.tld', 'untrusted-certificate');
		now = 59 * 60 * 1000;
		await notifier.notify('remote.tld', 'untrusted-certificate');
		expect(banner.create).toHaveBeenCalledTimes(1);

		await notifier.notify('remote.tld', 'name-mismatch');
		await notifier.notify('other.tld', 'untrusted-certificate');
		expect(banner.create).toHaveBeenCalledTimes(3);

		now = 61 * 60 * 1000;
		await notifier.notify('remote.tld', 'untrusted-certificate');
		expect(banner.create).toHaveBeenCalledTimes(4);
	});

	it('keeps a refused room join in the audit log (R1)', async () => {
		const createAuditServerEvent = jest.fn(async () => undefined);
		mockModel('ServerEvents', { createAuditServerEvent });
		mockModel('Rooms', { findOneByXMPPMucJid: async () => null });
		const configuration = { domain: 'rc.tld', port: 5269, mucSubdomain: 'conference', tlsCert: '', tlsKey: '', domainAllowList: [] };
		const { delegates } = new XMPPServerService().toCoreConfig(configuration as unknown as XMPPServerConfiguration);

		await expect(delegates?.authorizeMucJoin?.({ roomId: 'gone', occupantJid: 'alice@remote.tld/pc', nick: 'alice' })).resolves.toEqual({
			allow: false,
			reason: 'forbidden',
		});
		expect(createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.join.refused',
			{ room: null, occupant: 'alice@remote.tld/pc', refusal: 'no-room' },
			expect.anything(),
		);
	});
});
