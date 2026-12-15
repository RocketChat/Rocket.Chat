import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';
import { buildGroupchatMessage, historyLimits, MAX_JOIN_HISTORY, parseJoinPresence } from './stanzas';
import type { MucArchivedMessage } from '../config';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';
const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'>SECRET</x></label></securitylabel>";
const NOW = new Date('2026-12-04T12:00:00Z');

const joinWith = (history = '') =>
	p(`<presence from='alice@remote.tld/pc' to='${ROOM}/alice'><x xmlns='http://jabber.org/protocol/muc'>${history}</x></presence>`);

const archived = (count: number, extra: Partial<MucArchivedMessage> = {}): MucArchivedMessage[] =>
	Array.from({ length: count }, (_, i) => ({
		id: `m${i + 1}`,
		nick: 'bob',
		body: `message ${i + 1}`,
		ts: new Date(NOW.getTime() - (count - i) * 60_000),
		...extra,
	}));

const setup = (deps: Partial<MucRoomDeps> = {}) => {
	const sent: Element[] = [];
	const room = new MucRoom({ roomJid: ROOM, send: (stanza) => sent.push(stanza), emit: () => undefined, now: () => NOW, ...deps });
	const replayed = () => sent.filter((stanza) => stanza.name === 'message' && stanza.getChild('body'));
	return { room, sent, replayed };
};

describe('discussion history (fmn-spiral-6 history)', () => {
	describe('how much a joiner asks for (R2)', () => {
		it('gives at most 20 messages, fewer when the joiner asks for fewer, and none when it asks for none', () => {
			expect(historyLimits(undefined, NOW)).toEqual({ limit: MAX_JOIN_HISTORY });
			expect(MAX_JOIN_HISTORY).toBe(20);
			expect(historyLimits({ maxstanzas: 5 }, NOW)).toEqual({ limit: 5 });
			expect(historyLimits({ maxstanzas: 500 }, NOW)).toEqual({ limit: 20 });
			expect(historyLimits({ maxstanzas: 0 }, NOW)).toEqual({ limit: 0 });
			expect(historyLimits({ maxchars: 0 }, NOW)).toEqual({ limit: 0, maxchars: 0 });
		});

		it('starts from the later of `seconds` ago and `since`', () => {
			const since = new Date('2026-12-04T11:00:00Z');
			expect(historyLimits({ seconds: 600 }, NOW).since).toEqual(new Date('2026-12-04T11:50:00Z'));
			expect(historyLimits({ seconds: 7200, since }, NOW).since).toEqual(since);
		});

		it('reads the request from the join presence, ignoring values that are not counts or dates', () => {
			expect(
				parseJoinPresence(joinWith("<history maxstanzas='3' seconds='60' maxchars='x' since='2026-12-04T11:00:00Z'/>"))?.history,
			).toEqual({ maxstanzas: 3, seconds: 60, maxchars: undefined, since: new Date('2026-12-04T11:00:00Z') });
			expect(parseJoinPresence(joinWith())?.history).toBeUndefined();
		});
	});

	it('replays the latest messages oldest first, from each author, with their time and archive id, before the subject (R2, R3)', async () => {
		const history = jest.fn(async () => archived(3));
		const { room, sent, replayed } = setup({ history });

		await room.handleJoin(joinWith("<history maxstanzas='3'/>"));

		expect(history).toHaveBeenCalledWith({ roomId: 'team', occupantJid: 'alice@remote.tld/pc', limit: 3 });
		expect(replayed().map((message) => message.getChildText('body'))).toEqual(['message 1', 'message 2', 'message 3']);
		const [first] = replayed();
		expect(first.attrs).toMatchObject({ from: `${ROOM}/bob`, to: 'alice@remote.tld/pc', type: 'groupchat' });
		expect(first.getChild('stanza-id', 'urn:xmpp:sid:0')?.attrs).toMatchObject({ id: 'm1', by: ROOM });
		expect(first.getChild('delay', 'urn:xmpp:delay')?.attrs).toMatchObject({ from: ROOM, stamp: '2026-12-04T11:57:00.000Z' });
		const subjectAt = sent.findIndex((stanza) => stanza.getChild('subject'));
		expect(subjectAt).toBeGreaterThan(sent.indexOf(replayed()[2]));
	});

	it('asks nothing and replays nothing when the joiner wants no history (R2)', async () => {
		const history = jest.fn(async () => archived(3));
		const { room, replayed } = setup({ history });

		await room.handleJoin(joinWith("<history maxstanzas='0'/>"));

		expect(history).not.toHaveBeenCalled();
		expect(replayed()).toEqual([]);
	});

	it('drops the oldest messages until the replay fits `maxchars` (R2)', async () => {
		const messages = archived(3);
		const size = buildGroupchatMessage({
			roomJid: ROOM,
			to: 'alice@remote.tld/pc',
			fromNick: 'bob',
			body: 'message 3',
			stanzaId: 'm3',
			delayedAt: messages[2].ts,
		}).toString().length;
		const { room, replayed } = setup({ history: async () => messages });

		await room.handleJoin(joinWith(`<history maxchars='${size * 2}'/>`));

		expect(replayed().map((message) => message.getChildText('body'))).toEqual(['message 2', 'message 3']);
	});

	it("leaves out messages whose label the joiner's server is not cleared for, and keeps the label on the others (R4)", async () => {
		const authorizeDelivery = jest.fn(async ({ securityLabel }: { securityLabel: Element }) =>
			securityLabel.toString().includes('SECRET') ? [] : ['remote.tld'],
		);
		const other = LABEL.replace('SECRET', 'UNCLASSIFIED');
		const { room, replayed } = setup({
			securityLabelsOn: () => true,
			authorizeDelivery,
			history: async () => [
				...archived(1, { id: 's1', securityLabel: p(LABEL) }),
				...archived(1, { id: 's2', securityLabel: p(LABEL) }),
				...archived(1, { id: 'u1', securityLabel: p(other) }),
				...archived(1, { id: 'n1' }),
			],
		});

		await room.handleJoin(joinWith());

		expect(replayed().map((message) => message.getChild('stanza-id')?.attrs.id)).toEqual(['u1', 'n1']);
		expect(replayed()[0].getChild('securitylabel', 'urn:xmpp:sec-label:0')).toBeDefined();
		expect(authorizeDelivery).toHaveBeenCalledTimes(2);
	});

	it('stamps each live message with its archive id: the Rocket.Chat id of a local one, the derived id of a remote one (R1)', async () => {
		const archiveIdOf = jest.fn(async () => 'derived-1');
		const { room, sent } = setup({ archiveIdOf });
		await room.handleJoin(joinWith());
		sent.length = 0;

		await room.broadcastFromLocal({ fromNick: 'bob', body: 'hi', id: 'rc-1' });
		await room.handleGroupchatMessage(
			p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='a-1'><body>yo</body></message>`),
		);

		const stanzaIds = sent.map((stanza) => stanza.getChild('stanza-id', 'urn:xmpp:sid:0')?.attrs);
		expect(stanzaIds).toEqual([
			{ xmlns: 'urn:xmpp:sid:0', id: 'rc-1', by: ROOM },
			{ xmlns: 'urn:xmpp:sid:0', id: 'derived-1', by: ROOM },
		]);
		expect(archiveIdOf).toHaveBeenCalledWith({ roomId: 'team', occupantJid: 'alice@remote.tld/pc', id: 'a-1' });
	});

	it('stamps no archive id on a correction, nor on a message whose id cannot be known (R1)', async () => {
		const { room, sent } = setup({ archiveIdOf: async () => undefined });
		await room.handleJoin(joinWith());
		sent.length = 0;

		await room.broadcastFromLocal({ fromNick: 'bob', body: 'fixed', id: 'rc-2', replaceId: 'rc-1' });
		await room.handleGroupchatMessage(p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat'><body>yo</body></message>`));

		expect(sent.map((stanza) => stanza.getChild('stanza-id'))).toEqual([undefined, undefined]);
	});
});
