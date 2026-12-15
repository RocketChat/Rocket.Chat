import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';

const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'/></label></securitylabel>";

const join = (jid: string, nick: string) =>
	p(`<presence from='${jid}' to='${ROOM}/${nick}'><x xmlns='http://jabber.org/protocol/muc'/></presence>`);

const setup = (authorizeJoin?: MucRoomDeps['authorizeJoin'], deps: Partial<MucRoomDeps> = {}) => {
	const sent: Element[] = [];
	const events: { event: string; args: unknown[] }[] = [];
	const room = new MucRoom({
		roomJid: ROOM,
		send: (stanza) => sent.push(stanza),
		emit: (event, ...args) => events.push({ event, args }),
		authorizeJoin,
		...deps,
	});
	return { room, sent, events };
};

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

	it('tells every newcomer the room is logged, with status 170 in its self-presence (fmn-spiral-6 logged-room R1)', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));

		const selfCodes = (to: string) =>
			sent
				.filter(
					(s) =>
						s.attrs.to === to &&
						s
							.getChild('x')
							?.getChildren('status')
							.some((status) => status.attrs.code === '110'),
				)
				.map((s) =>
					s
						.getChild('x')
						?.getChildren('status')
						.map((status) => status.attrs.code),
				);
		// 100: the room is non-anonymous (fmn-spiral-6 managed-rooms R4)
		expect(selfCodes('alice@remote.tld/pc')).toEqual([['100', '110', '170']]);
		expect(selfCodes('bob@other.tld/pc')).toEqual([['100', '110', '170']]);
		const othersPresence = sent.filter((s) => s.attrs.to === 'alice@remote.tld/pc' && s.attrs.from === 'team@conference.rc.tld/bob');
		expect(othersPresence).toHaveLength(1);
		expect(othersPresence.flatMap((s) => s.getChild('x')?.getChildren('status') ?? [])).toEqual([]);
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
		await room.setSubject('release planning');
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		const subject = sent.find((s) => s.name === 'message' && s.getChild('subject'));
		expect(subject?.attrs).toMatchObject({ from: ROOM, to: 'alice@remote.tld/pc', type: 'groupchat' });
		expect(subject?.getChildText('subject')).toBe('release planning');
		// It must be the last thing the newcomer receives
		expect(sent.indexOf(subject as (typeof sent)[number])).toBe(sent.length - 1);
	});

	it('tells remote occupants about a new subject, and nobody about an unchanged one (R19)', async () => {
		const { room, sent } = setup();
		await room.setSubject('release planning');
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld' });
		sent.length = 0;

		await room.setSubject('release planning');
		expect(sent).toHaveLength(0);

		await room.setSubject('retrospective');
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

		await room.handleGroupchatMessage(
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

		await room.handleGroupchatMessage(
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

		await room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m2'><body>fixed</body><replace xmlns='urn:xmpp:message-correct:0' id='m1'/></message>`,
			),
		);

		const relayed = sent.find((s) => s.attrs.to === 'bob@remote.tld/pc' && s.name === 'message');
		expect(relayed?.getChild('replace', 'urn:xmpp:message-correct:0')?.attrs.id).toBe('m1');
	});

	it('relays a retraction to the other occupants without an archive id of its own, and reports it (fmn-spiral-6 message-retraction R3, R6)', async () => {
		const { room, sent, events } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;
		events.length = 0;

		await room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='r1'><retract xmlns='urn:xmpp:message-retract:1' id='m1'/></message>`,
			),
		);

		const relayed = sent.find((s) => s.attrs.to === 'bob@remote.tld/pc' && s.name === 'message');
		expect(relayed?.getChild('retract', 'urn:xmpp:message-retract:1')?.attrs.id).toBe('m1');
		expect(relayed?.getChild('stanza-id', 'urn:xmpp:sid:0')).toBeUndefined();
		expect(events.find((e) => e.event === 'message')?.args[0]).toMatchObject({ retractId: 'm1' });
	});

	it('relays an unlabelled retraction with the label the decision gives it (fmn-spiral-6 message-retraction R3)', async () => {
		const authorizeDelivery = jest.fn(async ({ domains }: { domains: string[] }) => domains.filter((domain) => domain !== 'other.tld'));
		const { room, sent } = setup(undefined, {
			securityLabelsOn: () => true,
			authorizeMessage: async () => ({ accept: true, securityLabel: p(LABEL) }),
			authorizeDelivery,
		});
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		await room.handleJoin(join('carol@other.tld/pc', 'carol'));
		sent.length = 0;

		await room.handleGroupchatMessage(
			p(
				`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='r1'><retract xmlns='urn:xmpp:message-retract:1' id='m1'/></message>`,
			),
		);

		const relayed = sent.find((s) => s.attrs.to === 'bob@remote.tld/pc' && s.name === 'message');
		expect(relayed?.getChild('securitylabel', 'urn:xmpp:sec-label:0')).toBeDefined();
		// A server not cleared for the removed message never hears of its retraction
		expect(sent.some((s) => s.attrs.to === 'carol@other.tld/pc' && s.name === 'message')).toBe(false);
	});

	it('tells a sender who is not an occupant that it must join, and relays nothing (XEP-0045 §7.4)', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		sent.length = 0;

		await room.handleGroupchatMessage(p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='g1'><body>hi</body></message>`));

		expect(sent).toHaveLength(1);
		expect(sent[0].attrs).toMatchObject({ type: 'error', to: 'alice@remote.tld/pc' });
		expect(sent[0].getChild('error')?.getChild('not-acceptable')).toBeDefined();
	});

	it('answers a self-ping only for an occupant, so a client that lost its place joins again (XEP-0410)', async () => {
		const { room } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		const ping = (from: string) => p(`<iq type='get' id='p1' from='${from}' to='${ROOM}/alice'><ping xmlns='urn:xmpp:ping'/></iq>`);

		expect(room.answerSelfPing(ping('alice@remote.tld/pc')).attrs.type).toBe('result');
		const stranger = room.answerSelfPing(ping('alice@remote.tld/phone'));
		expect(stranger.attrs.type).toBe('error');
		expect(stranger.getChild('error')?.getChild('not-acceptable')).toBeDefined();
	});

	describe('occupant ids (fmn-spiral-6 occupant-id)', () => {
		const NS_OCCUPANT_ID = 'urn:xmpp:occupant-id:0';
		const idIn = (stanza: Element | undefined) => stanza?.getChild('occupant-id', NS_OCCUPANT_ID)?.attrs.id as string | undefined;

		it('stamps one id per account on its presence and messages, whatever the resource, and gives others their own (R2)', async () => {
			const { room, sent } = setup(undefined, { occupantIdSecret: 'secret' });
			room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld/rocketchat' });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
			sent.length = 0;

			await room.handleGroupchatMessage(p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='g1'><body>hi</body></message>`));
			await room.handleLeave(p(`<presence from='alice@remote.tld/pc' to='${ROOM}/alice' type='unavailable'/>`));
			await room.handleJoin(join('alice@remote.tld/phone', 'alice2'));

			const fromAlice = sent.filter((s) => s.attrs.to === 'bob@remote.tld/pc' && /\/alice2?$/.test(s.attrs.from));
			const ids = new Set(fromAlice.map(idIn));
			expect(fromAlice.length).toBeGreaterThanOrEqual(3);
			expect(ids.size).toBe(1);
			const [aliceId] = ids;
			expect(aliceId).toBeDefined();
			expect(aliceId).not.toContain('alice');

			await room.broadcastFromLocal({ fromNick: 'carol', body: 'from Rocket.Chat', id: 'm9' });
			const fromCarol = sent.find((s) => s.attrs.from === `${ROOM}/carol` && s.name === 'message');
			expect(idIn(fromCarol)).toBeDefined();
			expect(idIn(fromCarol)).not.toBe(aliceId);
		});

		it('gives the same account a different id in another room, and none without the secret (R2)', async () => {
			const first = setup(undefined, { occupantIdSecret: 'secret' });
			const other = new MucRoom({ roomJid: 'other@conference.rc.tld', send: (stanza) => first.sent.push(stanza), emit: () => undefined, occupantIdSecret: 'secret' });
			const plain = setup();
			await first.room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await other.handleJoin(p(`<presence from='alice@remote.tld/pc' to='other@conference.rc.tld/alice'><x xmlns='http://jabber.org/protocol/muc'/></presence>`));
			await plain.room.handleJoin(join('alice@remote.tld/pc', 'alice'));

			const selfId = (stanzas: Element[], roomJid: string) => idIn(stanzas.find((s) => s.name === 'presence' && s.attrs.from === `${roomJid}/alice`));
			expect(selfId(first.sent, ROOM)).toBeDefined();
			expect(selfId(first.sent, 'other@conference.rc.tld')).not.toBe(selfId(first.sent, ROOM));
			expect(selfId(plain.sent, ROOM)).toBeUndefined();
		});

		it('stamps history sent on join with the id of each author (R2)', async () => {
			const { room, sent } = setup(undefined, {
				occupantIdSecret: 'secret',
				history: async () => [{ id: 'h1', nick: 'carol', authorJid: 'carol@rc.tld', body: 'earlier', ts: new Date('2026-12-10T10:00:00Z') }],
			});
			room.addLocalOccupant({ nick: 'carol', realJid: 'carol@rc.tld/rocketchat' });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			const history = sent.find((s) => s.name === 'message' && s.getChildText('body') === 'earlier');
			const carolPresence = sent.find((s) => s.name === 'presence' && s.attrs.from === `${ROOM}/carol`);

			expect(idIn(history)).toBeDefined();
			expect(idIn(history)).toBe(idIn(carolPresence));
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
		room.addLocalOccupant({ nick: 'diego', realJid: 'diego@rc.tld', affiliation: 'owner' });
		sent.length = 0;

		room.invite({ inviteeJid: 'alice@remote.tld', inviterJid: 'diego@rc.tld', reason: 'join us' });

		expect(sent).toHaveLength(1);
		expect(sent[0].attrs).toMatchObject({ from: ROOM, to: 'alice@remote.tld' });
		expect(sent[0].getChild('x')?.getChild('invite')?.attrs.from).toBe('diego@rc.tld');
	});

	it('denies a join the authorizer rejects and applies the granted standing', async () => {
		const denied = setup(async () => ({ allow: false, reason: 'members-only' }));
		await denied.room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(denied.sent[0].attrs.type).toBe('error');
		expect(denied.sent[0].getChild('error')?.getChild('registration-required')).toBeDefined();
		expect(denied.room.listOccupants()).toHaveLength(0);

		const allowed = setup(async () => ({ allow: true, affiliation: 'owner' }));
		await allowed.room.handleJoin(join('alice@remote.tld/pc', 'alice'));

		expect(allowed.room.listOccupants()[0]).toMatchObject({ affiliation: 'owner', role: 'moderator' });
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

	it('tells each remote occupant the room is gone, with the reason, and empties it (fmn-spiral-6 managed-rooms R11)', async () => {
		const { room, sent } = setup();
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
		room.addLocalOccupant({ nick: 'diego', realJid: 'diego@rc.tld' });
		sent.length = 0;

		room.close('Moving on');

		expect(sent.map((s) => s.attrs.to).sort()).toEqual(['alice@remote.tld/pc', 'bob@remote.tld/pc']);
		for (const notice of sent) {
			const x = notice.getChild('x');
			expect(notice.attrs).toMatchObject({ from: `${ROOM}/${notice.attrs.to.split('@')[0]}`, type: 'unavailable' });
			expect(x?.getChild('item')?.attrs).toMatchObject({ affiliation: 'none', role: 'none' });
			expect(x?.getChild('destroy')?.getChildText('reason')).toBe('Moving on');
		}
		expect(room.listOccupants()).toEqual([]);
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

	describe('security labels', () => {
		const labelsOn = { securityLabelsOn: () => true };
		const labelOf = (stanza: Element | undefined) => stanza?.getChild('securitylabel', 'urn:xmpp:sec-label:0')?.toString();

		it('reflects an occupant message with its label and reports the label (security-labels R2, R13)', async () => {
			const { room, sent, events } = setup(undefined, labelsOn);
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await room.handleJoin(join('bob@remote.tld/pc', 'bob'));
			sent.length = 0;

			await room.handleGroupchatMessage(
				p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m1'><body>hi</body>${LABEL}</message>`),
			);

			const reflected = sent.filter((s) => s.name === 'message');
			expect(reflected).toHaveLength(2);
			reflected.forEach((stanza) => expect(labelOf(stanza)).toBe(p(LABEL).toString()));
			expect(reflected[0].getChild('securitylabel')).not.toBe(reflected[1].getChild('securitylabel'));
			const [event] = events.find((e) => e.event === 'message')?.args as [{ securityLabel?: Element }];
			expect(event.securityLabel?.toString()).toBe(p(LABEL).toString());
		});

		it('sends a local message with the label it is given (security-labels R1)', async () => {
			const { room, sent } = setup(undefined, labelsOn);
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			sent.length = 0;

			await room.broadcastFromLocal({ fromNick: 'carol', body: 'labelled', securityLabel: p(LABEL) });
			await room.broadcastFromLocal({ fromNick: 'carol', body: 'plain' });

			expect(labelOf(sent[0])).toBe(p(LABEL).toString());
			expect(labelOf(sent[1])).toBeUndefined();
		});

		it('sends the subject with its label at join and when the label changes (security-labels R15)', async () => {
			const { room, sent } = setup(undefined, labelsOn);
			await room.setSubject('Ops', p(LABEL));
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			const atJoin = sent.find((s) => s.getChild('subject'));
			expect(labelOf(atJoin)).toBe(p(LABEL).toString());

			sent.length = 0;
			await room.setSubject('Ops', p(LABEL));
			expect(sent).toHaveLength(0);
			await room.setSubject('Ops');
			expect(sent.map((s) => s.getChildText('subject'))).toEqual(['Ops']);
			expect(labelOf(sent[0])).toBeUndefined();
		});

		const labelled = (from: string, id: string, body = 'hi') =>
			p(`<message from='${from}' to='${ROOM}' type='groupchat' id='${id}'><body>${body}</body>${LABEL}</message>`);

		it('reflects no label while labels are off (security-labels R4)', async () => {
			const { room, sent, events } = setup();
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await room.handleJoin(join('bob@other.tld/pc', 'bob'));
			sent.length = 0;

			await room.handleGroupchatMessage(labelled('alice@remote.tld/pc', 'm1'));
			await room.broadcastFromLocal({ fromNick: 'carol', body: 'local', securityLabel: p(LABEL) });

			const messages = sent.filter((s) => s.name === 'message');
			expect(messages).toHaveLength(4);
			messages.forEach((stanza) => expect(labelOf(stanza)).toBeUndefined());
			expect(events.some((e) => e.event === 'message')).toBe(true);
		});

		it('refuses a message the decision refuses: an error to the sender, nothing reflected or reported (security-labels R12)', async () => {
			const authorizeMessage = jest.fn().mockResolvedValue({ accept: false, condition: 'policy-violation' });
			const { room, sent, events } = setup(undefined, { ...labelsOn, authorizeMessage });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await room.handleJoin(join('bob@other.tld/pc', 'bob'));
			sent.length = 0;
			events.length = 0;

			await room.handleGroupchatMessage(labelled('alice@remote.tld/pc', 'm1'));

			expect(authorizeMessage).toHaveBeenCalledWith(expect.objectContaining({ roomId: 'team', occupantJid: 'alice@remote.tld/pc' }));
			expect(sent).toHaveLength(1);
			expect(sent[0].attrs).toMatchObject({ type: 'error', to: 'alice@remote.tld/pc', id: 'm1' });
			expect(sent[0].getChild('error')?.getChild('policy-violation')).toBeDefined();
			expect(events.some((e) => e.event === 'message')).toBe(false);
		});

		it('refuses a message whose decision does not come in time (security-labels R12)', async () => {
			const authorizeMessage = jest.fn(() => new Promise<never>(() => undefined));
			const { room, sent, events } = setup(undefined, { ...labelsOn, authorizeMessage, decisionTimeoutMs: 5 });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			sent.length = 0;

			await room.handleGroupchatMessage(labelled('alice@remote.tld/pc', 'm1'));

			expect(sent.map((s) => s.attrs.type)).toEqual(['error']);
			expect(events.some((e) => e.event === 'message')).toBe(false);
		});

		it('reflects messages in the order they arrived, whatever order their decisions take (security-labels R12)', async () => {
			const authorizeMessage = jest.fn(
				({ message }: { message: Element }) =>
					new Promise<{ accept: true }>((resolve) => setTimeout(() => resolve({ accept: true }), message.attrs.id === 'm1' ? 20 : 0)),
			);
			const { room, sent } = setup(undefined, { ...labelsOn, authorizeMessage });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await room.handleJoin(join('bob@other.tld/pc', 'bob'));
			sent.length = 0;

			await Promise.all([
				room.handleGroupchatMessage(labelled('alice@remote.tld/pc', 'm1', 'first')),
				room.handleGroupchatMessage(labelled('alice@remote.tld/pc', 'm2', 'second')),
			]);

			expect(sent.filter((s) => s.attrs.to === 'bob@other.tld/pc').map((s) => s.getChildText('body'))).toEqual(['first', 'second']);
		});

		it('delivers a labelled message only to the domains cleared for it (security-labels R13)', async () => {
			const authorizeDelivery = jest.fn().mockResolvedValue(['remote.tld']);
			const { room, sent } = setup(undefined, { ...labelsOn, authorizeDelivery });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			await room.handleJoin(join('bob@other.tld/pc', 'bob'));
			sent.length = 0;

			await room.broadcastFromLocal({ fromNick: 'carol', body: 'labelled', securityLabel: p(LABEL) });
			await room.broadcastFromLocal({ fromNick: 'carol', body: 'plain' });

			expect(authorizeDelivery).toHaveBeenCalledTimes(1);
			expect(authorizeDelivery.mock.calls[0][0].domains.sort()).toEqual(['other.tld', 'remote.tld']);
			expect(sent.filter((s) => s.getChildText('body') === 'labelled').map((s) => s.attrs.to)).toEqual(['alice@remote.tld/pc']);
			expect(
				sent
					.filter((s) => s.getChildText('body') === 'plain')
					.map((s) => s.attrs.to)
					.sort(),
			).toEqual(['alice@remote.tld/pc', 'bob@other.tld/pc']);
		});

		it('delivers a labelled message to nobody when the delivery decision fails (security-labels R13)', async () => {
			const authorizeDelivery = jest.fn().mockRejectedValue(new Error('down'));
			const { room, sent } = setup(undefined, { ...labelsOn, authorizeDelivery });
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
			sent.length = 0;

			await room.broadcastFromLocal({ fromNick: 'carol', body: 'labelled', securityLabel: p(LABEL) });

			expect(sent).toHaveLength(0);
		});

		it('closes the join with an empty, unlabelled subject for a domain not cleared for its label (security-labels R15)', async () => {
			const authorizeDelivery = jest.fn().mockResolvedValue([]);
			const { room, sent } = setup(undefined, { ...labelsOn, authorizeDelivery });
			await room.setSubject('Ops', p(LABEL));
			await room.handleJoin(join('alice@remote.tld/pc', 'alice'));

			const subject = sent.find((s) => s.getChild('subject'));
			expect(subject?.getChildText('subject')).toBe('');
			expect(labelOf(subject)).toBeUndefined();
			expect(sent.indexOf(subject as Element)).toBe(sent.length - 1);
		});
	});
});
