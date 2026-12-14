import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { RemoteMucSession } from './RemoteMucSession';
import type { RemoteMucSessionDeps } from './RemoteMucSession';

const NS_MUC = 'http://jabber.org/protocol/muc';
const NS_CORRECT = 'urn:xmpp:message-correct:0';

const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'/></label></securitylabel>";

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
		onJoined: () => undefined,
		onJoinFailed: () => undefined,
		onOccupantJoined: () => undefined,
		onOccupantLeft: () => undefined,
		onMessage: () => undefined,
		...overrides,
	});
	return { session, sent };
};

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

	it('gives the room password with each join, and none when there is none (fmn-spiral-6 remote-rooms R10, R11)', async () => {
		const { session, sent } = createSession({ password: '1234' });
		await session.join();
		await session.join();

		expect(sent.map((presence) => presence.getChild('x', NS_MUC)?.getChildText('password'))).toEqual(['1234', '1234']);
		expect((await joinStanza()).getChild('x', NS_MUC)?.getChild('password')).toBeUndefined();
	});

	it('sends a correction with the id of the message it replaces', async () => {
		const { session, sent } = createSession();

		await session.sendMessage({ body: 'hi, fixed', id: 'm2', replaceId: 'm1' });

		expect(sent[0].attrs).toMatchObject({ to: 'team@conference.remote.tld', type: 'groupchat', id: 'm2' });
		expect(sent[0].getChild('replace', NS_CORRECT)?.attrs.id).toBe('m1');
	});

	it('sends a retraction naming the message, with a fallback for clients without it (fmn-spiral-6 message-retraction R2)', async () => {
		const { session, sent } = createSession();

		await session.sendMessage({ body: 'fallback', id: 'r1', retractId: 'stanza-1' });

		expect(sent[0].getChild('retract', 'urn:xmpp:message-retract:1')?.attrs.id).toBe('stanza-1');
		expect(sent[0].getChild('fallback', 'urn:xmpp:fallback:0')?.attrs.for).toBe('urn:xmpp:message-retract:1');
		expect(sent[0].getChildText('body')).toBe('fallback');
	});

	it('reports a received retraction, and the archive id the room gave our own message (fmn-spiral-6 message-retraction R2, R3)', () => {
		const onMessage = jest.fn();
		const onOwnMessageArchived = jest.fn();
		const { session } = createSession({ onMessage, onOwnMessageArchived });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='r1'><retract xmlns='urn:xmpp:message-retract:1' id='s9'/></message>",
			),
		);
		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/alice' type='groupchat' id='m1'><body>mine</body><stanza-id xmlns='urn:xmpp:sid:0' id='s10' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledTimes(1);
		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ fromNick: 'bob', retractId: 's9' }));
		expect(onOwnMessageArchived).toHaveBeenCalledWith({ id: 'm1', stanzaId: 's10' });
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

	// Known defect: ../../docs/fmn-spiral-6/room-rejoin/spec.md#d1-rocketchat-does-not-notice-it-left-a-room-hosted-on-another-server
	it.skip('joins again when the room answers its message with not-acceptable (fmn-spiral-6 room-rejoin D1)', async () => {
		const { session, sent } = createSession();
		await session.join();
		session.handlePresence(
			p(
				"<presence from='team@conference.remote.tld/alice'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='member' role='participant'/><status code='110'/></x></presence>",
			),
		);
		await session.sendMessage({ body: 'anyone?', id: 'm1' });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld' type='error' id='m1'><error type='modify'><not-acceptable xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></message>",
			),
		);
		await Promise.resolve();

		const joins = sent.filter((stanza) => stanza.name === 'presence' && stanza.getChild('x', NS_MUC));
		expect(joins.map((presence) => presence.attrs.to)).toEqual(['team@conference.remote.tld/alice', 'team@conference.remote.tld/alice']);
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

	describe('security labels (carriage only)', () => {
		it('sends a message to the room with the label it is given (security-labels R16)', async () => {
			const { session, sent } = createSession();
			await session.sendMessage({ body: 'hi', id: 'm1', securityLabel: p(LABEL) });
			expect(sent[0].getChild('securitylabel', 'urn:xmpp:sec-label:0')?.toString()).toBe(p(LABEL).toString());
		});

		it('reports the label of a message from the room (security-labels R17)', () => {
			const onMessage = jest.fn();
			const { session } = createSession({ onMessage });
			session.handleMessage(
				p(
					`<message from='team@conference.remote.tld/bob' to='alice@rc.tld/xmpp' type='groupchat' id='m1'><body>hi</body>${LABEL}</message>`,
				),
			);
			expect(onMessage.mock.calls[0][0].securityLabel?.toString()).toBe(p(LABEL).toString());
		});
	});
});
