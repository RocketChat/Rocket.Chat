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
const encodeXmppLabel = jest.fn();
const xmppSubjectLabel = jest.fn();
const evaluateUsersAllowedInRoom = jest.fn();
const xmppLabelCatalog = jest.fn();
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
		encodeXmppLabel: (...args: unknown[]) => encodeXmppLabel(...args),
		xmppSubjectLabel: (...args: unknown[]) => xmppSubjectLabel(...args),
		evaluateUsersAllowedInRoom: (...args: unknown[]) => evaluateUsersAllowedInRoom(...args),
		xmppLabelCatalog: (...args: unknown[]) => xmppLabelCatalog(...args),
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
	server: {
		domain: string;
		refuseMessage: jest.Mock;
		failMessage: jest.Mock;
		sendChatMessage: jest.Mock;
		mucBroadcastMessage: jest.Mock;
		mucSendToRemoteRoom: jest.Mock;
		mucCreateRoom: jest.Mock;
	};
	messageIdSecret: string;
	registerHostedRoom(room: unknown): Promise<void>;
	sendMessage(message: unknown, room: unknown, user: unknown): Promise<void>;
	joinRemoteMUC(uid: string, rid: string): Promise<void>;
	loadSecurityLabelsOn(): Promise<void>;
	onIncomingDirectMessage(event: IncomingChatMessage): Promise<void>;
	handleIncomingDirectMessage(event: IncomingChatMessage): Promise<void>;
	onRemoteMucMessage(event: XMPPServerEventMap['muc.remoteMessage']): Promise<void>;
	toCoreConfig(config: XMPPServerConfiguration): XMPPServerConfig;
};

const setup = async ({ labelsOn }: { labelsOn: boolean }) => {
	settings.set('ABAC_Enabled', labelsOn);
	settings.set('ABAC_Security_Labels_Enabled', labelsOn);
	mockModel('AbacSecurityPolicies', { findActive: async () => ({ _id: 'policy' }) });
	mockModel('XmppPeerClearances', {
		findAll: async () => [{ _id: 'remote.tld', abacAttributes: PEER_CLEARANCE }],
		findOneByDomain: async (domain: string) => (domain === 'remote.tld' ? { _id: domain, abacAttributes: PEER_CLEARANCE } : null),
	});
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
	internals.server = {
		domain: 'rc.tld',
		refuseMessage: jest.fn(),
		failMessage: jest.fn().mockResolvedValue(undefined),
		sendChatMessage: jest.fn(),
		mucBroadcastMessage: jest.fn(),
		mucSendToRemoteRoom: jest.fn(),
		mucCreateRoom: jest.fn(),
	};
	internals.messageIdSecret = 'secret';
	internals.joinRemoteMUC = jest.fn();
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
		encodeXmppLabel.mockReset();
		xmppSubjectLabel.mockReset();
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

	it('answers internal-server-error to the sender of a direct message that could not be stored, instead of dropping it silently', async () => {
		const service = await setup({ labelsOn: true });
		authorizeXmppMessage.mockResolvedValue({ accept: true, label: SECRET_LABEL });
		saveMessageFromFederation.mockRejectedValue(new Error('peer clearance changed'));
		const event = dm();

		await expect(service.handleIncomingDirectMessage(event)).rejects.toThrow('peer clearance changed');

		expect(service.server.failMessage).toHaveBeenCalledWith(event.raw);
		expect(service.server.refuseMessage).not.toHaveBeenCalled();
	});

	it('does not answer a direct message that was stored or refused with a failure', async () => {
		const service = await setup({ labelsOn: true });
		authorizeXmppMessage.mockResolvedValueOnce({ accept: true, label: SECRET_LABEL });
		await service.handleIncomingDirectMessage(dm());
		authorizeXmppMessage.mockResolvedValueOnce({ accept: false, condition: 'policy-violation', reason: 'peer-not-cleared' });
		await service.handleIncomingDirectMessage(dm());

		expect(service.server.failMessage).not.toHaveBeenCalled();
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

	describe('outbound', () => {
		const user = { _id: 'bob', username: 'bob' };
		const labelled = { _id: 'm1', rid: 'r', msg: 'hi', securityLabel: SECRET_LABEL };
		const dmRoom = { _id: 'dm1', xmppFederation: { version: 1, role: 'dm', with: 'alice@remote.tld', origin: 'remote.tld' } };
		const remoteRoom = {
			_id: 'r1',
			xmppFederation: { version: 1, role: 'remote-muc', muc: 'ops@conference.remote.tld', origin: 'conference.remote.tld' },
		};
		const hostedRoom = { _id: 'r2', xmppFederation: { version: 1, role: 'host-muc', muc: 'team@conference.rc.tld', origin: 'rc.tld' } };

		it('sends only the text of a message with a file, never the file (fmn-spiral-6 file-transfer R4)', async () => {
			const service = await setup({ labelsOn: false });
			const withFile = {
				_id: 'f1',
				rid: 'dm1',
				msg: 'see attached',
				file: { _id: 'up1', name: 'report.pdf', type: 'application/pdf' },
				files: [{ _id: 'up1', name: 'report.pdf', type: 'application/pdf' }],
				attachments: [{ title: 'report.pdf', title_link: '/file-upload/up1/report.pdf', type: 'file' }],
			};

			await service.sendMessage(withFile, dmRoom, user);

			const [sent] = service.server.sendChatMessage.mock.calls[0] as [Record<string, unknown>];
			expect(sent).toEqual({ from: expect.any(String), to: 'alice@remote.tld', body: 'see attached', id: 'f1' });
		});

		it('sends a labelled direct message with its label to a server cleared for it (security-labels R1, R10)', async () => {
			const service = await setup({ labelsOn: true });
			encodeXmppLabel.mockResolvedValue(LABEL);
			permittedXmppPeers.mockResolvedValue(['remote.tld']);

			await service.sendMessage(labelled, dmRoom, user);

			expect(permittedXmppPeers).toHaveBeenCalledWith({ label: LABEL, peers: [{ domain: 'remote.tld', abacAttributes: PEER_CLEARANCE }] });
			const [sent] = service.server.sendChatMessage.mock.calls[0] as [{ securityLabel?: Element; to: string }];
			expect(sent.to).toBe('alice@remote.tld');
			expect(sent.securityLabel?.toString()).toBe(p(LABEL).toString());
		});

		it('withholds a labelled message from a server not cleared for it, and one whose label cannot be written (security-labels R10, R20)', async () => {
			const service = await setup({ labelsOn: true });
			encodeXmppLabel.mockResolvedValue(LABEL);
			permittedXmppPeers.mockResolvedValue([]);
			await service.sendMessage(labelled, dmRoom, user);
			await service.sendMessage(labelled, remoteRoom, user);

			encodeXmppLabel.mockResolvedValue(undefined);
			await service.sendMessage(labelled, hostedRoom, user);

			expect(permittedXmppPeers).toHaveBeenLastCalledWith(
				expect.objectContaining({ peers: [expect.objectContaining({ domain: 'conference.remote.tld' })] }),
			);
			expect(service.server.sendChatMessage).not.toHaveBeenCalled();
			expect(service.server.mucSendToRemoteRoom).not.toHaveBeenCalled();
			expect(service.server.mucBroadcastMessage).not.toHaveBeenCalled();
		});

		it('hands a hosted room the label and leaves each server to the room (security-labels R13)', async () => {
			const service = await setup({ labelsOn: true });
			encodeXmppLabel.mockResolvedValue(LABEL);

			await service.sendMessage(labelled, hostedRoom, user);

			expect(permittedXmppPeers).not.toHaveBeenCalled();
			const [sent] = service.server.mucBroadcastMessage.mock.calls[0] as [{ securityLabel?: Element; roomId: string }];
			expect(sent.roomId).toBe('team');
			expect(sent.securityLabel?.toString()).toBe(p(LABEL).toString());
		});

		it('sends without a label while labels are off (security-labels R4)', async () => {
			const service = await setup({ labelsOn: false });

			await service.sendMessage(labelled, remoteRoom, user);

			expect(encodeXmppLabel).not.toHaveBeenCalled();
			expect(service.server.mucSendToRemoteRoom).toHaveBeenCalledWith(expect.not.objectContaining({ securityLabel: expect.anything() }));
		});
	});

	it('asks a correction to keep the label of the message it replaces (security-labels R18)', async () => {
		const service = await setup({ labelsOn: true });
		authorizeXmppMessage.mockResolvedValue({ accept: false, condition: 'not-acceptable', reason: 'label-changed' });
		const event = { ...dm(), replaceId: 'orig' };

		await service.onIncomingDirectMessage(event);

		expect(authorizeXmppMessage).toHaveBeenCalledWith(expect.objectContaining({ replaces: expect.any(String) }));
		expect(service.server.refuseMessage).toHaveBeenCalledWith(event.raw, 'not-acceptable');
		expect(saveMessageFromFederation).not.toHaveBeenCalled();
	});

	it('registers a hosted room with its subject labelled, and unlabelled while labels are off (security-labels R4, R15)', async () => {
		const room = {
			_id: 'r2',
			t: 'p',
			topic: 'Ops',
			xmppFederation: { version: 1, role: 'host-muc', muc: 'team@conference.rc.tld', origin: 'rc.tld' },
		};
		const on = await setup({ labelsOn: true });
		xmppSubjectLabel.mockResolvedValue(LABEL);
		await on.registerHostedRoom(room);
		const [created] = on.server.mucCreateRoom.mock.calls[0] as [{ subject: string; subjectLabel?: Element }];
		expect(created.subject).toBe('Ops');
		expect(created.subjectLabel?.toString()).toBe(p(LABEL).toString());

		const off = await setup({ labelsOn: false });
		await off.registerHostedRoom(room);
		expect(off.server.mucCreateRoom).toHaveBeenCalledWith(expect.not.objectContaining({ subjectLabel: expect.anything() }));
	});

	it('admits a remote occupant to a room with attributes only as far as their server is cleared (security-labels R14)', async () => {
		const service = await setup({ labelsOn: true });
		const configuration = { domain: 'rc.tld', port: 5269, mucSubdomain: 'conference', tlsCert: '', tlsKey: '', domainAllowList: [] };
		const { delegates } = service.toCoreConfig(configuration as unknown as XMPPServerConfiguration);
		mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1', t: 'p', name: 'ops', abacAttributes: PEER_CLEARANCE }) });
		mockModel('Users', { findOneByUsername: async () => null });

		evaluateUsersAllowedInRoom.mockResolvedValue({ allowed: true, userIds: [] });
		await expect(delegates?.authorizeMucJoin?.({ roomId: 'ops', occupantJid: 'alice@remote.tld/pc', nick: 'alice' })).resolves.toEqual({
			allow: false,
			reason: 'forbidden',
		});

		evaluateUsersAllowedInRoom.mockResolvedValue({ allowed: true, userIds: ['u-alice@remote.tld'] });
		mockModel('Users', {
			findOneByUsername: async () => ({
				_id: 'u-alice@remote.tld',
				xmppFederation: { version: 1, jid: 'alice@remote.tld', origin: 'remote.tld' },
			}),
		});
		await expect(
			delegates?.authorizeMucJoin?.({ roomId: 'ops', occupantJid: 'alice@remote.tld/pc', nick: 'alice' }),
		).resolves.toMatchObject({
			allow: true,
		});
		expect(evaluateUsersAllowedInRoom).toHaveBeenCalledWith(['u-alice@remote.tld'], expect.objectContaining({ _id: 'r1' }), {
			audit: false,
		});
	});

	it('gives a remote server the catalog of a hosted room, limited by what it is cleared for (security-labels R19)', async () => {
		const service = await setup({ labelsOn: true });
		const configuration = { domain: 'rc.tld', port: 5269, mucSubdomain: 'conference', tlsCert: '', tlsKey: '', domainAllowList: [] };
		const { delegates } = service.toCoreConfig(configuration as unknown as XMPPServerConfiguration);
		mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1', name: 'ops' }) });
		xmppLabelCatalog.mockResolvedValue([{ selector: 'SECRET', default: true, label: LABEL }]);

		const catalog = await delegates?.labelCatalog?.({ roomId: 'ops', requesterDomain: 'remote.tld' });

		expect(xmppLabelCatalog).toHaveBeenCalledWith({ rid: 'r1', peerAttributes: PEER_CLEARANCE });
		expect(catalog).toEqual({ restrict: true, items: expect.any(Array) });
		expect(catalog).toMatchObject({ restrict: true, items: [{ selector: 'SECRET', default: true }] });
		expect(catalog?.items[0].securityLabel.toString()).toBe(p(LABEL).toString());

		mockModel('Rooms', { findOneByXMPPMucJid: async () => null });
		await expect(delegates?.labelCatalog?.({ roomId: 'gone', requesterDomain: 'remote.tld' })).resolves.toBeUndefined();
	});
});
