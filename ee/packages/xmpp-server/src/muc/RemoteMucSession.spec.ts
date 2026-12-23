import { parse } from 'ltx';
import type Element from 'ltx/lib/Element.js';

import { OutboundChatStates } from '../chatstates/OutboundChatStates.js';
import { RemoteMucSession } from './RemoteMucSession.js';
import type { RemoteMucSessionDeps } from './RemoteMucSession.js';

const NS_MUC = 'http://jabber.org/protocol/muc';
const NS_CORRECT = 'urn:xmpp:message-correct:0';
const NS_CHATSTATES = 'http://jabber.org/protocol/chatstates';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const createSession = (overrides: Partial<RemoteMucSessionDeps> = {}): { session: RemoteMucSession; sent: Element[] } => {
	const sent: Element[] = [];
	const session = new RemoteMucSession({
		roomJid: 'team@conference.remote.tld',
		localBareJid: 'alice@rc.tld',
		nick: 'alice',
		send: async (stanza) => {
			sent.push(stanza);
		},
		chatStates: new OutboundChatStates({ enabled: true, sendPaused: () => undefined }),
		onJoined: () => undefined,
		onJoinFailed: () => undefined,
		onOccupantJoined: () => undefined,
		onOccupantLeft: () => undefined,
		onMessage: () => undefined,
		onChatState: () => undefined,
		...overrides,
	});
	return { session, sent };
};

/** The room's own presence with status 110, which admits the member it joined as `alice`. */
const admit = (session: RemoteMucSession) =>
	session.handlePresence(
		p(
			"<presence from='team@conference.remote.tld/alice'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='member' role='participant'/><status code='110'/></x></presence>",
		),
	);

const joinStanza = async (maxHistoryStanzas?: number): Promise<Element> => {
	const { session, sent } = createSession({ maxHistoryStanzas });
	await session.join();
	return sent[0];
};

describe('RemoteMucSession', () => {
	it('leaves discussion history to the room default when no cap is given', async () => {
		const presence = await joinStanza();

		expect(presence.attrs.to).toBe('team@conference.remote.tld/alice');
		expect(presence.getChild('x', NS_MUC)?.getChild('history')).toBeUndefined();
	});

	it('asks the room to cap the discussion history it replays on join', async () => {
		const presence = await joinStanza(0);

		expect(presence.getChild('x', NS_MUC)?.getChild('history')?.attrs.maxstanzas).toBe('0');
	});

	it('sends a correction with the id of the message it replaces', async () => {
		const { session, sent } = createSession();

		await session.sendMessage({ body: 'hi, fixed', id: 'm2', replaceId: 'm1' });

		expect(sent[0].attrs).toMatchObject({ to: 'team@conference.remote.tld', type: 'groupchat', id: 'm2' });
		expect(sent[0].getChild('replace', NS_CORRECT)?.attrs.id).toBe('m1');
	});

	it('puts active on a message to the remote room (R11)', async () => {
		const { session, sent } = createSession();

		await session.sendMessage({ body: 'hi', id: 'm1' });

		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<message from="alice@rc.tld/rocketchat" to="team@conference.remote.tld" type="groupchat" id="m1"><body>hi</body><active xmlns="${NS_CHATSTATES}"/></message>`,
		]);
	});

	it("sends the member's chat state alone from their occupant JID, once per change (R7)", async () => {
		const { session, sent } = createSession();
		await session.join();
		admit(session);
		sent.length = 0;

		await session.reportActivity({ typing: true });
		await session.reportActivity({ typing: true });
		await session.reportActivity({ typing: false });

		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<message from="alice@rc.tld/rocketchat" to="team@conference.remote.tld" type="groupchat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
			`<message from="alice@rc.tld/rocketchat" to="team@conference.remote.tld" type="groupchat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
		]);
	});

	it("ends the member's chat session when they leave or their join fails, so their next typing sends composing again (R17)", async () => {
		const chatStates = new OutboundChatStates({ enabled: true, sendPaused: () => undefined });
		const typeThenEnd = async (end: (session: RemoteMucSession) => Promise<void>, { admitted = true } = {}) => {
			const { session, sent } = createSession({ chatStates });
			await session.join();
			if (admitted) {
				admit(session);
			}
			await session.reportActivity({ typing: true });
			await end(session);
			return sent.filter((stanza) => stanza.name === 'message').map((stanza) => stanza.getChildElements()[0]?.name);
		};

		const left = await typeThenEnd((session) => session.leave());
		// Typing while the join is unanswered sends nothing (R7), so the refusal leaves nothing recorded either
		const refused = await typeThenEnd(
			async (session) =>
				session.handlePresence(
					p(
						"<presence from='team@conference.remote.tld/alice' type='error'><error type='cancel'><conflict xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></presence>",
					),
				),
			{ admitted: false },
		);
		const afterwards = await typeThenEnd(async () => undefined);
		chatStates.dispose();

		expect([left, refused, afterwards]).toEqual([['composing'], [], ['composing']]);
	});

	it('sends no chat state until the room admits the member, and records none meanwhile (R7)', async () => {
		const { session, sent } = createSession();
		await session.join();
		sent.length = 0;

		await session.reportActivity({ typing: true });
		await session.sendPaused();
		admit(session);
		await session.reportActivity({ typing: true });

		expect(sent.map((stanza) => stanza.getChildElements()[0]?.name)).toEqual(['composing']);
	});

	it('sends the room nothing more once it removes the member, and keeps going through a nick change (remote-muc R16)', async () => {
		const chatStates = new OutboundChatStates({ enabled: true, sendPaused: () => undefined });
		const typingAfterOwnUnavailable = async (codes: number[]) => {
			const { session, sent } = createSession({ chatStates });
			await session.join();
			admit(session);
			session.handlePresence(
				p(
					`<presence from='team@conference.remote.tld/alice' type='unavailable'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='none' role='none'/>${codes.map((code) => `<status code='${code}'/>`).join('')}</x></presence>`,
				),
			);
			await session.reportActivity({ typing: true });
			await session.sendPaused();
			return sent.filter((stanza) => stanza.name === 'message').map((stanza) => stanza.getChildElements()[0]?.name);
		};

		const kicked = await typingAfterOwnUnavailable([307, 110]);
		const banned = await typingAfterOwnUnavailable([301]);
		const renamed = await typingAfterOwnUnavailable([303, 110]);
		chatStates.dispose();

		expect([kicked, banned, renamed]).toEqual([[], [], ['composing', 'paused']]);
	});

	it('reports a chat state alone and the one on a message, from any nick but its own (R10)', () => {
		const onMessage = jest.fn();
		const onChatState = jest.fn();
		const { session } = createSession({ onMessage, onChatState });

		session.handleMessage(
			p(`<message from='team@conference.remote.tld/bob' type='groupchat'><composing xmlns='${NS_CHATSTATES}'/></message>`),
		);
		session.handleMessage(
			p(
				`<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`,
			),
		);
		session.handleMessage(
			p(`<message from='team@conference.remote.tld/alice' type='groupchat'><composing xmlns='${NS_CHATSTATES}'/></message>`),
		);
		session.handleMessage(p("<message from='team@conference.remote.tld/bob' type='groupchat'><x xmlns='jabber:x:event'/></message>"));

		expect(onChatState.mock.calls.map(([event]) => [event.fromNick, event.chatState])).toEqual([['bob', 'composing']]);
		expect(onMessage.mock.calls.map(([event]) => [event.fromNick, event.body, event.chatState])).toEqual([['bob', 'hi', 'active']]);
	});

	it('reports the message a received correction replaces', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m2'><body>fixed</body><replace id='m1' xmlns='urn:xmpp:message-correct:0'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ fromNick: 'bob', body: 'fixed', senderId: 'm2', replaceId: 'm1' }));
	});

	it('reports the id attribute a correction references and the XEP-0421 occupant id, whatever id the room assigned (message-corrections R4)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><origin-id xmlns='urn:xmpp:sid:0' id='o1'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/><occupant-id xmlns='urn:xmpp:occupant-id:0' id='occ-bob'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'room-id', originId: 'o1', senderId: 'm1', occupantId: 'occ-bob' }),
		);
	});

	it('reports the id the sender gave a message alongside the one the room assigned (message-deduplication R2, R3)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='rc-msg-id'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ id: 'room-id', originId: 'rc-msg-id' }));
	});

	describe('real JIDs of occupants (remote-muc R6)', () => {
		const occupantPresence = (nick: string, item: string, type?: string): Element =>
			p(
				`<presence from='team@conference.remote.tld/${nick}'${type ? ` type='${type}'` : ''}><x xmlns='http://jabber.org/protocol/muc#user'><item ${item} affiliation='member' role='participant'/></x></presence>`,
			);

		it('knows the real JID a non-anonymous room discloses for a nick', () => {
			const { session } = createSession();

			session.handlePresence(occupantPresence('bob', "jid='bob@remote.tld/phone'"));

			expect(session.realJidOf('bob')).toBe('bob@remote.tld/phone');
		});

		it('knows no real JID when a semi-anonymous room hides it', () => {
			const { session } = createSession();

			session.handlePresence(occupantPresence('bob', ''));

			expect(session.realJidOf('bob')).toBeUndefined();
		});

		it('forgets the real JID once the occupant leaves, so a later holder of the nick is not taken for them', () => {
			const { session } = createSession();

			session.handlePresence(occupantPresence('bob', "jid='bob@remote.tld/phone'"));
			session.handlePresence(occupantPresence('bob', "jid='bob@remote.tld/phone'", 'unavailable'));

			expect(session.realJidOf('bob')).toBeUndefined();
		});
	});

	it('takes as the room id only a stanza-id the room stamped, whatever an occupant added (message-deduplication R2)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='bob@remote.tld'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='Team@Conference.Remote.TLD'/></message>",
			),
		);
		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m2'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='bob@remote.tld'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual(['room-id', undefined]);
	});

	it("ignores a stanza-id naming an occupant's address in the room (message-deduplication R2)", () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='team@conference.remote.tld/bob'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/></message>",
			),
		);
		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m2'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='team@conference.remote.tld/bob'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual(['room-id', undefined]);
	});

	// Known defect: ../../docs/specs/message-deduplication.md#d4-a-room-without-xep-0359-passes-an-occupants-stanza-id-on
	it.skip('takes no room stanza-id from a room that has not advertised XEP-0359 (message-deduplication D4)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='chosen-by-bob' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual([undefined]);
	});

	it('skips a room stanza-id without an id for a later one that has it (message-deduplication R2)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' by='team@conference.remote.tld'/><stanza-id xmlns='urn:xmpp:sid:0' id='' by='team@conference.remote.tld'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual(['room-id']);
	});

	it('prefers the XEP-0359 origin id over the stanza id as the sender id', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='client-id'><body>hi</body><origin-id xmlns='urn:xmpp:sid:0' id='origin'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ id: undefined, senderId: 'client-id', originId: 'origin' }));
	});
});
