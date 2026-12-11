import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';
import { OutboundChatStates } from '../chatstates/OutboundChatStates';
import { parseChatState } from '../xml/chatStates';
import { NS_CHATSTATES } from '../xml/namespaces';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';

const join = (jid: string, nick: string) =>
	p(`<presence from='${jid}' to='${ROOM}/${nick}'><x xmlns='http://jabber.org/protocol/muc'/></presence>`);

const setup = (authorizeJoin?: MucRoomDeps['authorizeJoin']) => {
	const sent: Element[] = [];
	const events: { event: string; args: unknown[] }[] = [];
	let chatStatesEnabled = true;
	const chatStates = new OutboundChatStates({
		enabled: chatStatesEnabled,
		sendPaused: (target) => {
			if (target.kind === 'room') {
				room.sendLocalPaused(target.memberJid);
			}
		},
	});
	const room = new MucRoom({
		roomJid: ROOM,
		send: (stanza) => sent.push(stanza),
		emit: (event, ...args) => events.push({ event, args }),
		authorizeJoin,
		chatStates,
		chatStatesEnabled: () => chatStatesEnabled,
	});
	const setChatStatesEnabled = (enabled: boolean) => {
		chatStatesEnabled = enabled;
		chatStates.setEnabled(enabled);
	};
	return { room, sent, events, setChatStatesEnabled };
};

const chatStateFrom = (from: string, state: string, id = 'cs1') =>
	p(`<message from='${from}' to='${ROOM}' type='groupchat' id='${id}'><${state} xmlns='${NS_CHATSTATES}'/></message>`);

/** What each stanza sent carries, in order: recipient, author's nick, body and chat state. */
const summarize = (stanzas: Element[]) =>
	stanzas.map((stanza) => ({
		to: stanza.attrs.to,
		from: stanza.attrs.from,
		body: stanza.getChildText('body') ?? undefined,
		chatState: parseChatState(stanza),
	}));

describe('MucRoom', () => {
	it('admits a first occupant with self-presence 110, and never claims 201', async () => {
		const { room, sent, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		const selfPresence = sent.find((s) => s.attrs.to === 'alice@remote.tld/pc' && s.getChild('x')?.getChildren('status').length);
		const codes = selfPresence
			?.getChild('x')
			?.getChildren('status')
			.map((s) => s.attrs.code);
		expect(codes).toContain('110');
		// 201 would send the client into the room-creation/configuration flow for a room it did not create
		expect(codes).not.toContain('201');
		expect(events.map((e) => e.event)).toContain('occupantJoined');
		expect(room.listOccupants().map((o) => o.nick)).toEqual(['alice']);
	});

	it.each([
		['joins', 0],
		['rejoins', 1],
	])('sends a newcomer who %s their own presence once, as the 110 self-presence (R6)', async (_, earlierJoins) => {
		const { room, sent } = setup();
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		for (let i = 0; i < earlierJoins; i++) {
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		}
		sent.length = 0;
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		const ownPresences = sent.filter(
			(s) => s.name === 'presence' && s.attrs.to === 'alice@remote.tld/pc' && s.attrs.from === `${ROOM}/alice`,
		);
		expect(ownPresences).toHaveLength(1);
		expect(
			ownPresences[0]
				.getChild('x')
				?.getChildren('status')
				.map((s) => s.attrs.code),
		).toContain('110');
	});

	it('closes the join with the room subject', async () => {
		const { room, sent } = setup();
		room.setSubject('release planning');
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		const subject = sent.find((s) => s.name === 'message' && s.getChild('subject'));
		expect(subject?.attrs).toMatchObject({ from: ROOM, to: 'alice@remote.tld/pc', type: 'groupchat' });
		expect(subject?.getChildText('subject')).toBe('release planning');
		// It must be the last thing the newcomer receives
		expect(sent.indexOf(subject as (typeof sent)[number])).toBe(sent.length - 1);
	});

	it('tells remote occupants about a new subject, and nobody about an unchanged one (R19)', async () => {
		const { room, sent } = setup();
		room.setSubject('release planning');
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		sent.length = 0;

		room.setSubject('release planning');
		expect(sent).toHaveLength(0);

		room.setSubject('retrospective');
		expect(sent).toHaveLength(1);
		expect(sent[0].attrs).toMatchObject({ from: ROOM, to: 'alice@remote.tld/pc', type: 'groupchat' });
		expect(sent[0].getChildText('subject')).toBe('retrospective');
	});

	it('sends the existing roster to a newcomer and announces them to others', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		sent.length = 0;
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));

		expect(sent.some((s) => s.attrs.to === 'bob@remote.tld/pc' && s.attrs.from === `${ROOM}/alice`)).toBe(true);
		expect(sent.some((s) => s.attrs.to === 'alice@remote.tld/pc' && s.attrs.from === `${ROOM}/bob`)).toBe(true);
	});

	it('rejects a nick already taken by a different JID with a conflict error', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		sent.length = 0;
		await room.handleJoin(join('mallory@remote.tld/pc', 'alice'));

		expect(sent[0].attrs.type).toBe('error');
		expect(sent[0].getChild('error')?.getChild('conflict')).toBeDefined();
		expect(room.listOccupants()).toHaveLength(1);
	});

	it('refuses the second of two simultaneous joins under one nick with a conflict (R5)', async () => {
		const { room, sent } = setup(async () => ({ allow: true }));

		await Promise.all([room.handleJoin(join('alice@remote.tld/pc', 'nick')), room.handleJoin(join('mallory@remote.tld/pc', 'nick'))]);

		const conflicts = sent.filter((stanza) => stanza.getChild('error')?.getChild('conflict'));
		expect(conflicts.map((stanza) => stanza.attrs.to)).toEqual(['mallory@remote.tld/pc']);
		expect(room.listOccupants().map((occupant) => occupant.realJid)).toEqual(['alice@remote.tld/pc']);
	});

	it('broadcasts groupchat messages to remote occupants and emits an event', async () => {
		const { room, sent, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(
			p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m1'><body>hello room</body></message>`),
		);

		const delivered = sent.filter((s) => s.name === 'message' && s.getChildText('body') === 'hello room');
		expect(delivered.map((s) => s.attrs.to).sort()).toEqual(['alice@remote.tld/pc', 'bob@remote.tld/pc']);
		expect(events.find((e) => e.event === 'message')).toBeDefined();
	});

	it('reports the message a received correction replaces (message-corrections R3)', async () => {
		const { room, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		events.length = 0;

		room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m2'><body>fixed</body><replace xmlns='urn:xmpp:message-correct:0' id='m1'/></message>`,
			),
		);

		expect(events.find((e) => e.event === 'message')?.args[0]).toMatchObject({ body: 'fixed', id: 'm2', replaceId: 'm1' });
	});

	it('relays a correction to the other occupants with its replace id (message-corrections R5)', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;

		room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m2'><body>fixed</body><replace xmlns='urn:xmpp:message-correct:0' id='m1'/></message>`,
			),
		);

		const relayed = sent.find((s) => s.attrs.to === 'bob@remote.tld/pc' && s.name === 'message');
		expect(relayed?.getChild('replace', 'urn:xmpp:message-correct:0')?.attrs.id).toBe('m1');
	});

	it("reflects an occupant's chat state to every remote occupant, sender included, with its id (R9)", async () => {
		const { room, sent, events } = setup();
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(chatStateFrom('alice@remote.tld/pc', 'composing'));

		expect(sent.map((stanza) => stanza.toString())).toEqual(
			['alice@remote.tld/pc', 'bob@remote.tld/pc'].map(
				(to) => `<message from="${ROOM}/alice" to="${to}" type="groupchat" id="cs1"><composing xmlns="${NS_CHATSTATES}"/></message>`,
			),
		);
		expect(events).toEqual([
			{
				event: 'chatStateReceived',
				args: [{ fromNick: 'alice', fromJid: 'alice@remote.tld/pc', chatState: 'composing', raw: expect.anything() }],
			},
		]);
	});

	it('reflects nothing from a non-occupant (R9)', async () => {
		const { room, sent, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		room.handleLeave(p(`<presence from='bob@remote.tld/pc' to='${ROOM}/bob' type='unavailable'/>`));
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(chatStateFrom('mallory@remote.tld/pc', 'composing'));
		room.handleGroupchatMessage(chatStateFrom('bob@remote.tld/pc', 'composing'));
		room.handleGroupchatMessage(chatStateFrom('alice@remote.tld/laptop', 'composing'));

		// No error either: a non-occupant's message is dropped as it always was
		expect(sent).toEqual([]);
		expect(events).toEqual([]);
	});

	it('drops a groupchat without a body that carries no chat state, or two (hosted-muc R13, chat-states R3)', async () => {
		const { room, sent, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='r1'><received xmlns='urn:xmpp:receipts' id='m1'/></message>`,
			),
		);
		room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='r2'><active xmlns='${NS_CHATSTATES}'/><composing xmlns='${NS_CHATSTATES}'/></message>`,
			),
		);

		expect(sent).toEqual([]);
		expect(events).toEqual([]);
	});

	it('keeps the chat state an occupant put on a reflected message (R11)', async () => {
		const { room, sent, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m1'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`,
			),
		);
		room.handleGroupchatMessage(
			p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m2'><body>again</body></message>`),
		);

		expect(summarize(sent)).toEqual([
			{ to: 'alice@remote.tld/pc', from: `${ROOM}/alice`, body: 'hi', chatState: 'active' },
			{ to: 'bob@remote.tld/pc', from: `${ROOM}/alice`, body: 'hi', chatState: 'active' },
			{ to: 'alice@remote.tld/pc', from: `${ROOM}/alice`, body: 'again', chatState: undefined },
			{ to: 'bob@remote.tld/pc', from: `${ROOM}/alice`, body: 'again', chatState: undefined },
		]);
		expect(events.map((event) => event.args[0])).toEqual([
			expect.objectContaining({ id: 'm1', chatState: 'active' }),
			expect.objectContaining({ id: 'm2', chatState: undefined }),
		]);
	});

	it("sends a local member's chat state from their nick to every remote occupant (R7)", async () => {
		const { room, sent } = setup();
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;

		room.reportLocalActivity({ nick: 'carol', typing: true });
		room.reportLocalActivity({ nick: 'carol', typing: true });
		room.reportLocalActivity({ nick: 'carol', typing: false });
		room.reportLocalActivity({ nick: 'alice', typing: true });
		room.reportLocalActivity({ nick: 'nobody', typing: true });

		expect(sent.map((stanza) => stanza.toString())).toEqual(
			['composing', 'paused'].flatMap((state) =>
				['alice@remote.tld/pc', 'bob@remote.tld/pc'].map(
					(to) => `<message from="${ROOM}/carol" to="${to}" type="groupchat"><${state} xmlns="${NS_CHATSTATES}"/></message>`,
				),
			),
		);
	});

	it("puts active on a local member's message (R11)", async () => {
		const { room, sent } = setup();
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		sent.length = 0;

		room.reportLocalActivity({ nick: 'carol', typing: true });
		room.broadcastFromLocal({ fromNick: 'carol', body: 'hi', id: 'm1' });
		room.broadcastFromLocal({ fromNick: 'carol', body: 'hi, fixed', id: 'm2', replaceId: 'm1' });
		// A stop that arrives after the message sends nothing: active is the last state sent (chat-states R16)
		room.reportLocalActivity({ nick: 'carol', typing: false });

		expect(sent.map((stanza) => [stanza.attrs.id ?? null, stanza.getChildText('body'), parseChatState(stanza)])).toEqual([
			[null, null, 'composing'],
			['m1', 'hi', 'active'],
			['m2', 'hi, fixed', 'active'],
		]);
	});

	it('reflects no body-less chat state while chat states are off (R12)', async () => {
		const { room, sent, events, setChatStatesEnabled } = setup();
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		setChatStatesEnabled(false);
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(chatStateFrom('alice@remote.tld/pc', 'composing'));
		room.reportLocalActivity({ nick: 'carol', typing: true });

		expect(sent).toEqual([]);
		// Whether to show it is the caller's to decide, as for a chat state in a DM
		expect(events.map((event) => event.event)).toEqual(['chatStateReceived']);
	});

	it('reflects a message with a body without its chat state while chat states are off (R12)', async () => {
		const { room, sent, events, setChatStatesEnabled } = setup();
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		setChatStatesEnabled(false);
		sent.length = 0;
		events.length = 0;

		room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m1'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`,
			),
		);
		room.broadcastFromLocal({ fromNick: 'carol', body: 'hello', id: 'm2' });

		expect(summarize(sent)).toEqual([
			{ to: 'alice@remote.tld/pc', from: `${ROOM}/alice`, body: 'hi', chatState: undefined },
			{ to: 'bob@remote.tld/pc', from: `${ROOM}/alice`, body: 'hi', chatState: undefined },
			{ to: 'alice@remote.tld/pc', from: `${ROOM}/carol`, body: 'hello', chatState: undefined },
			{ to: 'bob@remote.tld/pc', from: `${ROOM}/carol`, body: 'hello', chatState: undefined },
		]);
		expect(events.map((event) => event.args[0])).toEqual([expect.objectContaining({ id: 'm1', chatState: 'active' })]);
	});

	describe('with the 15-second wait', () => {
		beforeEach(() => {
			jest.useFakeTimers();
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it("ends a member's wait without paused when they leave the room (R18)", async () => {
			const { room, sent } = setup();
			room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
			room.addLocalOccupant({ nick: 'dave', realJid: 'dave@rc.tld' });
			room.addLocalOccupant({ nick: 'erin', realJid: 'erin@rc.tld' });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			sent.length = 0;

			room.reportLocalActivity({ nick: 'carol', typing: true });
			room.reportLocalActivity({ nick: 'dave', typing: true });
			room.reportLocalActivity({ nick: 'erin', typing: true });
			room.removeLocalOccupant('carol');
			room.kick('dave');
			jest.advanceTimersByTime(15_000);

			expect(sent.map((stanza) => [stanza.name, stanza.attrs.from, stanza.attrs.type ?? parseChatState(stanza)])).toEqual([
				['message', `${ROOM}/carol`, 'groupchat'],
				['message', `${ROOM}/dave`, 'groupchat'],
				['message', `${ROOM}/erin`, 'groupchat'],
				['presence', `${ROOM}/carol`, 'unavailable'],
				['presence', `${ROOM}/dave`, 'unavailable'],
				['message', `${ROOM}/erin`, 'groupchat'],
			]);
			expect(sent.map((stanza) => parseChatState(stanza) ?? null)).toEqual(['composing', 'composing', 'composing', null, null, 'paused']);
		});
	});

	it('does not deliver stanzas to local (virtual) occupants but keeps them in the roster', async () => {
		const { room, sent } = setup();
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		sent.length = 0;
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(sent.some((s) => s.attrs.to === 'carol@rc.tld')).toBe(false);
		expect(
			room
				.listOccupants()
				.map((o) => o.nick)
				.sort(),
		).toEqual(['alice', 'carol']);
	});

	it('invites a remote JID on behalf of a local member', () => {
		const { room, sent } = setup();
		room.addLocalOccupant({ nick: 'diego', realJid: 'diego@rc.tld', role: 'moderator' });
		sent.length = 0;

		room.invite({ inviteeJid: 'alice@remote.tld', inviterJid: 'diego@rc.tld', reason: 'join us' });

		expect(sent).toHaveLength(1);
		expect(sent[0].attrs).toMatchObject({ from: ROOM, to: 'alice@remote.tld' });
		expect(sent[0].getChild('x')?.getChild('invite')?.attrs.from).toBe('diego@rc.tld');
	});

	it('denies a join the authorizer rejects and applies the granted role', async () => {
		const denied = setup(async () => ({ allow: false, reason: 'members-only' }));
		await denied.room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(denied.sent[0].attrs.type).toBe('error');
		expect(denied.sent[0].getChild('error')?.getChild('registration-required')).toBeDefined();
		expect(denied.room.listOccupants()).toHaveLength(0);

		const allowed = setup(async () => ({ allow: true, role: 'moderator' }));
		await allowed.room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(allowed.room.listOccupants()[0].role).toBe('moderator');
	});

	it('refuses a banned occupant with forbidden (hosted-muc R4)', async () => {
		const { room, sent } = setup(async () => ({ allow: false, reason: 'banned' }));
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(sent[0].getChild('error')?.attrs.type).toBe('auth');
		expect(sent[0].getChild('error')?.getChild('forbidden')).toBeDefined();
		expect(room.listOccupants()).toHaveLength(0);
	});

	it('refuses with forbidden a join to a room the authorizer says no room hosts (hosted-muc R4)', async () => {
		const { room, sent } = setup(async () => ({ allow: false, reason: 'forbidden' }));
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(sent[0].getChild('error')?.attrs.type).toBe('auth');
		expect(sent[0].getChild('error')?.getChild('forbidden')).toBeDefined();
		expect(room.listOccupants()).toHaveLength(0);
	});

	it('finds an occupant by bare JID regardless of resource', async () => {
		const { room } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(room.findOccupantByJid('alice@remote.tld')?.nick).toBe('alice');
		expect(room.findOccupantByJid('mallory@remote.tld')).toBeUndefined();
	});

	it('kicks an occupant with status 307', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;

		room.kick('bob');
		const kickNotice = sent.find((s) => s.attrs.to === 'alice@remote.tld/pc' && s.attrs.type === 'unavailable');
		expect(
			kickNotice
				?.getChild('x')
				?.getChildren('status')
				.map((s) => s.attrs.code),
		).toContain('307');
		expect(room.listOccupants().map((o) => o.nick)).toEqual(['alice']);
	});

	it('tells the kicked occupant they were removed, with 307 and 110 (R9)', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;

		room.kick('bob');
		const ownNotice = sent.find((s) => s.attrs.to === 'bob@remote.tld/pc');
		expect(ownNotice?.attrs).toMatchObject({ from: `${ROOM}/bob`, type: 'unavailable' });
		expect(
			ownNotice
				?.getChild('x')
				?.getChildren('status')
				.map((s) => s.attrs.code),
		).toEqual(['307', '110']);
	});

	it('tells the kicked occupant before the remaining occupants (R9)', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;

		room.kick('bob');
		const ownIndex = sent.findIndex((s) => s.attrs.to === 'bob@remote.tld/pc' && s.attrs.type === 'unavailable');
		const aliceIndex = sent.findIndex((s) => s.attrs.to === 'alice@remote.tld/pc' && s.attrs.type === 'unavailable');
		expect(ownIndex).toBeGreaterThan(-1);
		expect(aliceIndex).toBeGreaterThan(ownIndex);
	});
});
