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
	it('reads the clearances at start and again whenever one changes (security-labels R6)', async () => {
		const findAll = jest
			.fn()
			.mockResolvedValueOnce([{ _id: 'peer.example', abacAttributes: SECRET }])
			.mockResolvedValueOnce([]);
		mockModel('XmppPeerClearances', { findAll });
		const service = new XMPPServerService();

		await service.started();
		expect(service.getPeerClearance('peer.example')).toEqual(SECRET);

		await handlers.get('abac.xmppPeerClearancesChanged')?.();
		expect(service.getPeerClearance('peer.example')).toBeUndefined();
	});

	it('clears every peer for nothing when the clearances cannot be read (security-labels R5, R20)', async () => {
		const findAll = jest
			.fn()
			.mockResolvedValueOnce([{ _id: 'peer.example', abacAttributes: SECRET }])
			.mockRejectedValueOnce(new Error('database down'));
		mockModel('XmppPeerClearances', { findAll });
		const service = new XMPPServerService();

		await service.started();
		await handlers.get('abac.xmppPeerClearancesChanged')?.();

		expect(service.getPeerClearance('peer.example')).toBeUndefined();
		expect(service.getPeerClearance('other.example')).toBeUndefined();
	});
});
