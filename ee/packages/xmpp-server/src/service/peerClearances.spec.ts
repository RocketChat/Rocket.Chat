import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';

const handlers = new Map<string, () => Promise<void>>();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent(event: string, handler: () => Promise<void>) {
			handlers.set(event, handler);
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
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

const SECRET = [{ key: 'classification', values: ['SECRET'] }];

describe('XMPPServerService peer clearances', () => {
	it('reads a clearance from the database at each decision, so a change is seen without any event (security-labels R6)', async () => {
		const findOneByDomain = jest
			.fn()
			.mockResolvedValueOnce({ _id: 'peer.example', abacAttributes: SECRET })
			.mockResolvedValueOnce(null);
		mockModel('XmppPeerClearances', { findOneByDomain });
		const service = new XMPPServerService();

		await expect(service.getPeerClearance('peer.example')).resolves.toEqual(SECRET);
		await expect(service.getPeerClearance('peer.example')).resolves.toBeUndefined();
		expect(findOneByDomain).toHaveBeenCalledTimes(2);
		expect(findOneByDomain).toHaveBeenCalledWith('peer.example');
	});

	it('clears a peer for nothing when its clearance cannot be read (security-labels R5, R20)', async () => {
		mockModel('XmppPeerClearances', { findOneByDomain: jest.fn().mockRejectedValue(new Error('database down')) });
		const service = new XMPPServerService();

		await expect(service.getPeerClearance('peer.example')).resolves.toBeUndefined();
	});
});
