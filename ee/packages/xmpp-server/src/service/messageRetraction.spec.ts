import { mockModel } from '@rocket.chat/models/testing';
import { parse as parseXml } from 'ltx';

import { XMPPServerService } from './XMPPServerService';
import { deriveInboundMessageId } from './helpers/messageId';

const deleteMessage = jest.fn();
const saveMessageFromFederation = jest.fn();
const authorizeXmppMessage = jest.fn();
const encodeXmppLabel = jest.fn();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
	api: { broadcast: jest.fn() },
	Abac: {
		authorizeXmppMessage: (...args: unknown[]) => authorizeXmppMessage(...args),
		encodeXmppLabel: (...args: unknown[]) => encodeXmppLabel(...args),
	},
	Message: {
		deleteMessage: (...args: unknown[]) => deleteMessage(...args),
		saveMessageFromFederation: (...args: unknown[]) => saveMessageFromFederation(...args),
	},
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

const SECRET = 'secret';
const ana = { _id: 'u-ana', username: 'ana@prosody.test' };
const bob = { _id: 'u-bob', username: 'bob@prosody.test' };
const bruno = { _id: 'u-bruno', username: 'bruno' };

type Internals = {
	server: Record<string, jest.Mock | string>;
	messageIdSecret: string;
	joinRemoteMUC: jest.Mock;
	retractMessage(message: unknown, room: unknown, user: unknown): Promise<void>;
	receiveMessage(message: unknown): Promise<void>;
	recordRemoteArchiveId(event: unknown): Promise<void>;
	securityLabelsOn: boolean;
	getPeerClearance: jest.Mock;
	authorizeLabelledMessage(
		rid: string,
		peerDomain: string,
		labels: unknown[],
		correction: { authorKey: string; retractId?: string },
	): Promise<{ accept: boolean }>;
	authorizeMucMessage(
		mucDomain: string,
		params: { roomId: string; occupantJid: string; message: unknown },
	): Promise<{ accept: boolean; securityLabel?: { toString(): string } }>;
};

const setup = (stored: Record<string, unknown>[] = []) => {
	const setStanzaId = jest.fn();
	mockModel('Messages', {
		findOneById: async (id: string) => stored.find((message) => message._id === id) ?? null,
		findOneByFederationId: async (eventId: string) =>
			stored.find((message) => (message.federation as { eventId?: string } | undefined)?.eventId === eventId) ?? null,
		setXmppRoomStanzaIdByIdAndRoomId: setStanzaId,
	});
	mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1' }) });
	const service = new XMPPServerService() as unknown as Internals;
	service.server = {
		domain: 'rc.test',
		sendChatMessage: jest.fn(),
		mucBroadcastMessage: jest.fn(),
		mucSendToRemoteRoom: jest.fn(),
	};
	service.messageIdSecret = SECRET;
	service.joinRemoteMUC = jest.fn();
	return { service, setStanzaId };
};

const inbound = (retractId: string, author = ana, authorKey = 'ana@prosody.test') => ({
	rid: 'r1',
	author,
	authorKey,
	originDomain: 'prosody.test',
	body: 'fallback',
	senderId: 'r-1',
	retractId,
});

describe('XMPPServerService message retraction (fmn-spiral-6 message-retraction)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	describe('sending a delete (R2)', () => {
		const message = { _id: 'm1', rid: 'r1', msg: 'hello', u: bruno };

		it('names the message by its own id in a direct message and in a room hosted here', async () => {
			const { service } = setup();
			await service.retractMessage(message, { _id: 'r1', xmppFederation: { version: 1, role: 'dm', with: 'ana@prosody.test' } }, bruno);
			await service.retractMessage(
				message,
				{ _id: 'r1', xmppFederation: { version: 1, role: 'host-muc', muc: 'lobby@conference.rc.test' } },
				bruno,
			);

			expect(service.server.sendChatMessage).toHaveBeenCalledWith(
				expect.objectContaining({ from: 'bruno@rc.test', to: 'ana@prosody.test', retractId: 'm1' }),
			);
			expect(service.server.mucBroadcastMessage).toHaveBeenCalledWith(expect.objectContaining({ roomId: 'lobby', retractId: 'm1' }));
		});

		it('names the archive id a remote room gave the message, or its own id when the room gave none', async () => {
			const { service } = setup();
			const room = { _id: 'r1', xmppFederation: { version: 1, role: 'remote-muc', muc: 'ops@conference.prosody.test' } };
			await service.retractMessage({ ...message, xmppRoomStanzaId: 'stanza-9' }, room, bruno);
			await service.retractMessage(message, room, bruno);

			expect((service.server.mucSendToRemoteRoom as jest.Mock).mock.calls.map(([params]) => params.retractId)).toEqual(['stanza-9', 'm1']);
		});

		it('keeps the archive id a remote room gives a local message', async () => {
			const { service, setStanzaId } = setup();
			await service.recordRemoteArchiveId({ roomJid: 'ops@conference.prosody.test', localJid: 'bruno@rc.test', id: 'm1', stanzaId: 's1' });
			expect(setStanzaId).toHaveBeenCalledWith('m1', 'r1', 's1');
		});
	});

	describe('receiving a retraction (R3, R4)', () => {
		const byAna = (id: string, extra: Record<string, unknown> = {}) => ({ _id: id, rid: 'r1', msg: 'hi', u: ana, ...extra });

		it('deletes, as a local delete does, the author’s message named by its sender id, its archive id here or the remote room’s', async () => {
			const derived = deriveInboundMessageId(SECRET, { rid: 'r1', authorKey: 'ana@prosody.test', senderId: 'gajim-1' }) as string;
			const { service } = setup([
				byAna(derived),
				byAna('archived-here'),
				byAna('m-remote', { federation: { eventId: 'xmpp:prosody.test:r1:s7' } }),
			]);

			await service.receiveMessage(inbound('gajim-1'));
			await service.receiveMessage(inbound('archived-here'));
			await service.receiveMessage(inbound('s7'));

			expect(deleteMessage.mock.calls.map(([user, message]) => [user._id, message._id])).toEqual([
				['u-ana', derived],
				['u-ana', 'archived-here'],
				['u-ana', 'm-remote'],
			]);
			expect(saveMessageFromFederation).not.toHaveBeenCalled();
		});

		it('ignores, and never stores, a retraction of someone else’s message or of an unknown one', async () => {
			const { service } = setup([byAna('m1')]);

			await service.receiveMessage(inbound('m1', bob, 'bob@prosody.test'));
			await service.receiveMessage(inbound('nothing'));

			expect(deleteMessage).not.toHaveBeenCalled();
			expect(saveMessageFromFederation).not.toHaveBeenCalled();
		});

		it('takes a retraction that carries no label, and decides one that carries a label like any message (R3)', async () => {
			const { service } = setup();
			service.securityLabelsOn = true;
			service.getPeerClearance = jest.fn(async () => []);
			authorizeXmppMessage.mockResolvedValue({ accept: false, condition: 'policy-violation' });

			await expect(service.authorizeLabelledMessage('r1', 'prosody.test', [], { authorKey: 'ana@prosody.test', retractId: 'm1' })).resolves.toEqual(
				{ accept: true },
			);
			expect(authorizeXmppMessage).not.toHaveBeenCalled();

			await expect(
				service.authorizeLabelledMessage('r1', 'prosody.test', [parseXml('<securitylabel xmlns="urn:xmpp:sec-label:0"/>')], {
					authorKey: 'ana@prosody.test',
					retractId: 'm1',
				}),
			).resolves.toEqual({ accept: false, condition: 'policy-violation' });
		});

		it('relays an unlabelled retraction in a room hosted here with the label of the message it removes (R3)', async () => {
			const label = '<securitylabel xmlns="urn:xmpp:sec-label:0"><displaymarking>SECRET</displaymarking></securitylabel>';
			const { service } = setup([byAna('m1', { securityLabel: { classification: 4 } })]);
			service.securityLabelsOn = true;
			encodeXmppLabel.mockResolvedValue(label);
			const retraction = (id: string) =>
				parseXml(`<message type="groupchat" to="lobby@conference.rc.test"><retract xmlns="urn:xmpp:message-retract:1" id="${id}"/></message>`);

			const decision = await service.authorizeMucMessage('conference.rc.test', {
				roomId: 'lobby',
				occupantJid: 'ana@prosody.test/gajim',
				message: retraction('m1'),
			});
			expect(decision.accept).toBe(true);
			expect(decision.securityLabel?.toString()).toBe(label);

			const ofBob = await service.authorizeMucMessage('conference.rc.test', {
				roomId: 'lobby',
				occupantJid: 'bob@prosody.test/gajim',
				message: retraction('m1'),
			});
			expect(ofBob).toEqual({ accept: true });
		});

		it('changes nothing for a copy of a retraction already applied', async () => {
			const { service } = setup([byAna('m1', { t: 'rm' }), byAna('m2', { _hidden: true })]);

			await service.receiveMessage(inbound('m1'));
			await service.receiveMessage(inbound('m2'));

			expect(deleteMessage).not.toHaveBeenCalled();
		});
	});
});
