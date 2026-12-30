import { FederationMatrix, Message } from '@rocket.chat/core-services';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { message } from './message';

jest.mock('@rocket.chat/core-services', () => ({
	FederationMatrix: { getEventById: jest.fn() },
	Message: { saveMessageFromFederation: jest.fn(), refreshMatrixReplacement: jest.fn(), deleteMessage: jest.fn() },
}));
jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		getConfig: () => 'local',
		eventEmitterService: { on: jest.fn() },
		findStateAtEvent: async () =>
			new Map([
				['m.room.create:', {}],
				['m.room.join_rules:', { getJoinRule: () => 'invite' }],
				['m.room.encryption:', { getContent: () => ({ algorithm: 'm.megolm.v1.aes-sha2' }) }],
				['m.room.member:@alice:remote', { getMembership: () => 'join' }],
			]),
	},
}));

describe('Incoming encrypted Matrix replacements', () => {
	const sender = '@alice:remote';
	const roomId = '!room:remote';
	const algorithm = 'm.megolm.v1.aes-sha2';
	const content = { algorithm, session_id: 'session', ciphertext: 'encrypted' } as const;
	const original = {
		_id: 'rc-message',
		rid: 'room',
		u: { _id: 'alice', username: sender },
		msg: '',
		t: 'e2e',
		content,
		federation: { eventId: '$original', sender, version: 1, originServerTs: 100 },
	} as const;
	const lookup = jest.fn();
	const edit = { 'm.relates_to': { rel_type: 'm.replace', event_id: '$original' } };

	function receive(name: 'encrypted' | 'redaction', data: object) {
		const handler = jest.mocked(federationSDK.eventEmitterService.on).mock.calls.find(([key]) => key === `homeserver.matrix.${name}`);
		if (!handler) throw new Error('Missing Matrix handler');
		return (handler[1] as (payload: object) => Promise<void>)(data);
	}

	function encrypted(id: string, relation: object, author = sender) {
		return receive('encrypted', {
			event_id: id,
			event: { room_id: roomId, sender: author, origin_server_ts: 100, content: { ...content, ...relation } },
		});
	}

	beforeAll(() => {
		mockModel('Rooms', {
			findOneFederatedByMrid: async (id: string) =>
				id === roomId ? { _id: 'room', t: 'p', federation: { mrid: id, encryption: { algorithm } } } : null,
		});
		mockModel('Users', { findOneByUsername: async () => ({ _id: 'alice' }) });
		mockModel('Messages', { findOneByFederationId: lookup });
	});

	beforeEach(() => {
		jest.clearAllMocks();
		message();
		lookup.mockImplementation(async (id: string) => (id === '$original' ? original : null));
		jest.mocked(Message.saveMessageFromFederation).mockResolvedValue({ ...original, ts: new Date(100), _updatedAt: new Date(100) });
	});

	const thread = {
		'm.relates_to': {
			'rel_type': 'm.thread',
			'event_id': '$original',
			'is_falling_back': true,
			'm.in_reply_to': { event_id: '$original' },
		},
	};

	it('keeps an unavailable rich reply target opaque and permits the reply to start a thread', async () => {
		const quote = { 'm.relates_to': { 'm.in_reply_to': { event_id: '$unavailable' } } };
		lookup.mockResolvedValue(null);
		await encrypted('$original', quote);
		expect(Message.saveMessageFromFederation).toHaveBeenCalledWith(
			expect.objectContaining({
				federation_event_id: '$original',
				thread: undefined,
				encrypted: { sender, content: { ...content, ...quote } },
			}),
		);
		const root = { ...original, content: { ...content, ...quote } };
		lookup.mockImplementation(async (id: string) => (id === '$original' ? root : null));
		const explicit = {
			'm.relates_to': { ...thread['m.relates_to'], 'is_falling_back': false, 'm.in_reply_to': { event_id: '$previous' } },
		};
		await encrypted('$explicit', explicit);
		expect(Message.saveMessageFromFederation).toHaveBeenLastCalledWith(
			expect.objectContaining({
				federation_event_id: '$explicit',
				thread: { tmid: root._id, tshow: true },
				encrypted: { sender, content: { ...content, ...explicit } },
			}),
		);
		expect(lookup).not.toHaveBeenCalledWith('$unavailable');
		expect(lookup).not.toHaveBeenCalledWith('$previous');
	});

	it('maps only the thread root to a local id and keeps replacements on the saved reply', async () => {
		await encrypted('$reply', thread);
		expect(Message.saveMessageFromFederation).toHaveBeenCalledWith(
			expect.objectContaining({
				thread: { tmid: original._id, tshow: true },
				encrypted: { sender, content: { ...content, ...thread } },
			}),
		);
		const reply = { ...original, _id: 'local-reply', tmid: original._id, federation: { ...original.federation, eventId: '$reply' } };
		lookup.mockImplementation(async (id: string) => (id === '$reply' ? reply : original));
		await encrypted('$edit', { 'm.relates_to': { rel_type: 'm.replace', event_id: '$reply' } });
		await encrypted('$reply', thread);
		expect(Message.refreshMatrixReplacement).toHaveBeenLastCalledWith(reply);
		expect(Message.saveMessageFromFederation).toHaveBeenCalledTimes(1);
	});

	it.each([
		['is not known here', null],
		['was sent before the encryption', { ...original, t: undefined, msg: 'hello', content: undefined }],
	])('keeps a reply outside the thread when its root %s', async (_, root) => {
		lookup.mockImplementation(async (id: string) => (id === '$original' ? root : null));
		await encrypted('$reply', thread);
		expect(Message.saveMessageFromFederation).toHaveBeenCalledWith(
			expect.objectContaining({
				federation_event_id: '$reply',
				thread: undefined,
				encrypted: { sender, content: { ...content, ...thread } },
			}),
		);
	});

	it('drops the fields other clients add beside the ciphertext', async () => {
		const { 'm.relates_to': relation } = thread;
		await encrypted('$reply', {
			'org.example.hint': 'clear',
			'body': 'clear',
			'm.relates_to': { ...relation, 'org.example.hint': 'clear', 'm.in_reply_to': { event_id: '$original', extra: 'clear' } },
		});
		expect(Message.saveMessageFromFederation).toHaveBeenCalledWith(
			expect.objectContaining({ encrypted: { sender, content: { ...content, ...thread } } }),
		);
	});

	it('never promotes an invalid encrypted reply to the main timeline', async () => {
		for (const root of [
			{ ...original, rid: 'other' },
			{ ...original, tmid: 'nested' },
			{ ...original, _hidden: true },
			{ ...original, t: 'rm' },
			{ ...original, content: { ...content, ...thread } },
		]) {
			lookup.mockImplementation(async (id: string) => (id === '$original' ? root : null));
			await encrypted('$reply', thread);
		}
		await encrypted('$malformed', { 'm.relates_to': { rel_type: 'm.thread' } });
		expect(Message.saveMessageFromFederation).not.toHaveBeenCalled();
	});

	it('projects duplicate edits onto the original without creating messages', async () => {
		await encrypted('$edit', edit);
		await encrypted('$edit', edit);
		expect(Message.saveMessageFromFederation).not.toHaveBeenCalled();
		expect(Message.refreshMatrixReplacement).toHaveBeenCalledWith(original);
	});

	it('reconciles an earlier edit after saving the original', async () => {
		lookup.mockResolvedValue(null);
		await encrypted('$edit', edit);
		await encrypted('$original', {});
		expect(Message.saveMessageFromFederation).toHaveBeenCalledTimes(1);
		expect(Message.saveMessageFromFederation).toHaveBeenCalledWith(expect.objectContaining({ federation_event_id: '$original' }));
		expect(Message.refreshMatrixReplacement).toHaveBeenCalledWith(expect.objectContaining(original));
	});

	it('never saves a malformed, cross-room, hidden or foreign replacement as an ordinary message', async () => {
		await encrypted('$invalid', { 'm.relates_to': { rel_type: 'm.replace' } });
		await encrypted('$foreign', edit, '@other:remote');
		lookup.mockResolvedValue({ ...original, rid: 'different' });
		await encrypted('$cross-room', edit);
		lookup.mockResolvedValue({ ...original, _hidden: true });
		await encrypted('$hidden', edit);
		expect(Message.saveMessageFromFederation).not.toHaveBeenCalled();
		expect(Message.refreshMatrixReplacement).not.toHaveBeenCalled();
	});

	it('re-resolves an edit redacted by a moderator, without deleting the original', async () => {
		const redaction = { redacts: '$edit', replacementOf: '$original', event: { room_id: roomId, sender: '@moderator:remote' } };
		await receive('redaction', redaction);
		await receive('redaction', { ...redaction, event: { ...redaction.event, room_id: '!other:remote' } });
		expect(Message.refreshMatrixReplacement).toHaveBeenCalledTimes(1);
		expect(Message.refreshMatrixReplacement).toHaveBeenCalledWith(original);
		expect(Message.deleteMessage).not.toHaveBeenCalled();
		expect(FederationMatrix.getEventById).not.toHaveBeenCalled();
	});
});
