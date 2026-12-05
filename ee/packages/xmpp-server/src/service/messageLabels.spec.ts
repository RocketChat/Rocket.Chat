import { mockModel } from '@rocket.chat/models/testing';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';
import type { XMPPServerConfig } from '../config';
import type { IncomingChatMessage, XMPPServerEventMap } from '../events';

const settings = new Map<string, unknown>();
const authorizeXmppMessage = jest.fn();
const permittedXmppPeers = jest.fn();
const saveMessageFromFederation = jest.fn();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn() },
	Abac: {
		authorizeXmppMessage: (...args: unknown[]) => authorizeXmppMessage(...args),
		permittedXmppPeers: (...args: unknown[]) => permittedXmppPeers(...args),
	},
	Message: { saveMessageFromFederation: (...args: unknown[]) => saveMessageFromFederation(...args) },
	Room: {
		createDirectMessage: async () => ({ rid: 'dm1' }),
		createUserSubscription: jest.fn(),
	},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

jest.mock('./helpers/xmppUser', () => ({
	createOrUpdateXMPPUser: async ({ jid }: { jid: string }) => ({ _id: `u-${jid}`, username: jid }),
	createOrUpdateRoomOccupant: async (nick: string) => ({ _id: `u-${nick}`, username: nick }),
}));

const p = (xml: string): Element => parse(xml) as unknown as Element;

const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'/></label></securitylabel>";
const SECRET_LABEL = { classification: 'SECRET', categories: [] };
const PEER_CLEARANCE = [{ key: 'classification', values: ['SECRET'] }];

type Internals = {
	server: { domain: string; refuseMessage: jest.Mock };
	loadSecurityLabelsOn(): Promise<void>;
	onIncomingDirectMessage(event: IncomingChatMessage): Promise<void>;
	onRemoteMucMessage(event: XMPPServerEventMap['muc.remoteMessage']): Promise<void>;
	toCoreConfig(config: XMPPServerConfiguration): XMPPServerConfig;
};

const setup = async ({ labelsOn }: { labelsOn: boolean }) => {
	settings.set('ABAC_Enabled', labelsOn);
	settings.set('ABAC_Security_Labels_Enabled', labelsOn);
	mockModel('AbacSecurityPolicies', { findActive: async () => ({ _id: 'policy' }) });
	mockModel('XmppPeerClearances', { findAll: async () => [{ _id: 'remote.tld', abacAttributes: PEER_CLEARANCE }] });
	mockModel('Users', { findOneLocalByUsernameIgnoringCase: async () => ({ _id: 'bob', username: 'bob' }) });
	mockModel('Rooms', {
		findOneById: async () => ({ _id: 'dm1', xmppFederation: { version: 1, role: 'dm' } }),
		findOneByXMPPMucJid: async () => ({ _id: 'r1' }),
	});
	mockModel('Messages', { findOneByFederationId: async () => null, findOneById: async () => null });
	mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => ({ _id: 's1' }) });

	const service = new XMPPServerService();
	const internals = service as unknown as Internals;
	await service.started().catch(() => undefined);
	await internals.loadSecurityLabelsOn();
	internals.server = { domain: 'rc.tld', refuseMessage: jest.fn() };
	return internals;
};

const dm = (label = LABEL): IncomingChatMessage => {
	const raw = p(`<message from='alice@remote.tld/pc' to='bob@rc.tld' type='chat' id='m1'><body>hi</body>${label}</message>`);
	return { from: 'alice@remote.tld/pc', to: 'bob@rc.tld', body: 'hi', id: 'm1', raw };
};

describe('XMPPServerService message labels', () => {
	beforeEach(() => {
		authorizeXmppMessage.mockReset();
		permittedXmppPeers.mockReset();
		saveMessageFromFederation.mockReset();
	});

	it('refuses a direct message the decision refuses, with an error to the sender, and stores nothing (security-labels R7)', async () => {
		const service = await setup({ labelsOn: true });
		authorizeXmppMessage.mockResolvedValue({ accept: false, condition: 'policy-violation', reason: 'peer-not-cleared' });
		const event = dm();

		await service.onIncomingDirectMessage(event);

		expect(authorizeXmppMessage).toHaveBeenCalledWith({
			labels: [p(LABEL).toString()],
			peerDomain: 'remote.tld',
			peerAttributes: PEER_CLEARANCE,
			rid: 'dm1',
		});
		expect(service.server.refuseMessage).toHaveBeenCalledWith(event.raw, 'policy-violation');
		expect(saveMessageFromFederation).not.toHaveBeenCalled();
	});

	it('stores an accepted direct message with the label it was accepted with (security-labels R7, R9)', async () => {
		const service = await setup({ labelsOn: true });
		authorizeXmppMessage.mockResolvedValue({ accept: true, label: SECRET_LABEL });

		await service.onIncomingDirectMessage(dm());

		expect(service.server.refuseMessage).not.toHaveBeenCalled();
		expect(saveMessageFromFederation).toHaveBeenCalledWith(expect.objectContaining({ rid: 'dm1', msg: 'hi', securityLabel: SECRET_LABEL }));
	});

	it('ignores labels and asks for no decision while labels are off (security-labels R4)', async () => {
		const service = await setup({ labelsOn: false });

		await service.onIncomingDirectMessage(dm());

		expect(authorizeXmppMessage).not.toHaveBeenCalled();
		expect(saveMessageFromFederation).toHaveBeenCalledWith(expect.not.objectContaining({ securityLabel: expect.anything() }));
	});

	it('drops a refused message from a remote room without answering the room (security-labels R16)', async () => {
		const service = await setup({ labelsOn: true });
		authorizeXmppMessage.mockResolvedValue({ accept: false, condition: 'policy-violation', reason: 'room-not-cleared' });
		const raw = p(
			`<message from='ops@conference.remote.tld/alice' to='bob@rc.tld/rocketchat' type='groupchat'><body>hi</body>${LABEL}</message>`,
		);

		await service.onRemoteMucMessage({ roomJid: 'ops@conference.remote.tld', localJid: 'bob@rc.tld', fromNick: 'alice', body: 'hi', raw });

		expect(authorizeXmppMessage).toHaveBeenCalledWith(expect.objectContaining({ peerDomain: 'conference.remote.tld', rid: 'r1' }));
		expect(service.server.refuseMessage).not.toHaveBeenCalled();
		expect(saveMessageFromFederation).not.toHaveBeenCalled();
	});

	describe('hosted room delegates', () => {
		const configuration = {
			domain: 'rc.tld',
			port: 5269,
			mucSubdomain: 'conference',
			tlsCert: '',
			tlsKey: '',
			domainAllowList: [],
		} as unknown as XMPPServerConfiguration;

		it('refuses an occupant message as the decision does, and any message for a room it does not host (security-labels R12)', async () => {
			const service = await setup({ labelsOn: true });
			const { delegates } = service.toCoreConfig(configuration);
			authorizeXmppMessage.mockResolvedValue({ accept: false, condition: 'not-acceptable', reason: 'invalid-label' });
			const message = p(
				`<message from='alice@remote.tld/pc' to='team@conference.rc.tld' type='groupchat'><body>hi</body>${LABEL}</message>`,
			);

			await expect(delegates?.authorizeMucMessage?.({ roomId: 'team', occupantJid: 'alice@remote.tld/pc', message })).resolves.toEqual({
				accept: false,
				condition: 'not-acceptable',
			});
			expect(authorizeXmppMessage).toHaveBeenCalledWith(expect.objectContaining({ peerDomain: 'remote.tld', rid: 'r1' }));

			mockModel('Rooms', { findOneByXMPPMucJid: async () => null });
			await expect(delegates?.authorizeMucMessage?.({ roomId: 'gone', occupantJid: 'alice@remote.tld/pc', message })).resolves.toEqual({
				accept: false,
				condition: 'policy-violation',
			});
		});

		it('asks which domains may receive a label with what each is cleared for (security-labels R13)', async () => {
			const service = await setup({ labelsOn: true });
			const config = service.toCoreConfig(configuration);
			permittedXmppPeers.mockResolvedValue(['remote.tld']);

			await expect(
				config.delegates?.authorizeLabelDelivery?.({ roomId: 'team', securityLabel: p(LABEL), domains: ['remote.tld', 'other.tld'] }),
			).resolves.toEqual(['remote.tld']);
			expect(permittedXmppPeers).toHaveBeenCalledWith({
				label: p(LABEL).toString(),
				peers: [
					{ domain: 'remote.tld', abacAttributes: PEER_CLEARANCE },
					{ domain: 'other.tld', abacAttributes: undefined },
				],
			});
			expect(config.securityLabelsOn?.()).toBe(true);
		});
	});
});
