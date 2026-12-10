import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';
import { MucService } from './MucService';
import { DEFAULT_ARCHIVE_PAGE, MAX_ARCHIVE_PAGE, buildArchiveResult, parseArchiveQuery } from './archive';
import { resolveConfig } from '../config';
import type { MucArchivedMessage } from '../config';
import { buildDiscoReply } from '../iq/disco';
import type { Logger } from '../logger';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';
const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'>SECRET</x></label></securitylabel>";
const MAM = 'urn:xmpp:mam:2';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const queryIq = (payload: string, type = 'set') =>
	p(`<iq type='${type}' id='q1' from='alice@remote.tld/pc' to='${ROOM}'><query xmlns='${MAM}' queryid='f27'>${payload}</query></iq>`);

const form = (fields: Record<string, string>) =>
	`<x xmlns='jabber:x:data' type='submit'><field var='FORM_TYPE' type='hidden'><value>${MAM}</value></field>${Object.entries(fields)
		.map(([name, value]) => `<field var='${name}'><value>${value}</value></field>`)
		.join('')}</x>`;

const message = (id: string, extra: Partial<MucArchivedMessage> = {}): MucArchivedMessage => ({
	id,
	nick: 'bob',
	body: `body of ${id}`,
	ts: new Date('2026-12-04T11:00:00Z'),
	...extra,
});

const setup = (deps: Partial<MucRoomDeps> = {}) => {
	const sent: Element[] = [];
	const room = new MucRoom({ roomJid: ROOM, send: (stanza) => sent.push(stanza), emit: () => undefined, ...deps });
	return { room, sent };
};

const errorOf = (reply: Element) => reply.getChild('error')?.getChildElements()[0]?.name;

describe('archive queries (fmn-spiral-6 history)', () => {
	describe('reading a query (R6)', () => {
		it('reads the time filters and the page asked for', () => {
			expect(parseArchiveQuery(queryIq(form({ start: '2026-12-01T00:00:00Z' })).getChild('query') as Element)).toEqual({
				queryId: 'f27',
				start: new Date('2026-12-01T00:00:00Z'),
				fromEnd: false,
				max: DEFAULT_ARCHIVE_PAGE,
			});
			const paged = queryIq(`<set xmlns='http://jabber.org/protocol/rsm'><max>10</max><after>m5</after></set>`);
			expect(parseArchiveQuery(paged.getChild('query') as Element)).toMatchObject({ after: 'm5', max: 10, fromEnd: false });
			const last = queryIq(`<set xmlns='http://jabber.org/protocol/rsm'><max>500</max><before/></set>`);
			expect(parseArchiveQuery(last.getChild('query') as Element)).toMatchObject({ fromEnd: true, max: MAX_ARCHIVE_PAGE });
		});

		it('refuses filters and paging it does not support, and dates it cannot read, rather than ignore them', () => {
			const read = (payload: string) => parseArchiveQuery(queryIq(payload).getChild('query') as Element);
			expect(read(form({ with: 'carol@other.tld' }))).toMatchObject({ condition: 'feature-not-implemented' });
			expect(read(`<set xmlns='http://jabber.org/protocol/rsm'><index>3</index></set>`)).toMatchObject({
				condition: 'feature-not-implemented',
			});
			expect(read(form({ start: 'yesterday' }))).toMatchObject({ condition: 'bad-request' });
			expect(read(`<set xmlns='http://jabber.org/protocol/rsm'><max>-1</max></set>`)).toMatchObject({ condition: 'bad-request' });
		});
	});

	it('sends one forwarded result per message, oldest first, then closes with the first and last ids (R5)', async () => {
		const archive = jest.fn(async () => ({ allowed: true as const, messages: [message('m1'), message('m2')], complete: true }));
		const { room, sent } = setup({ archive });

		const reply = await room.answerArchiveQuery(queryIq(''));

		expect(archive).toHaveBeenCalledWith({
			roomId: 'team',
			requesterJid: 'alice@remote.tld/pc',
			fromEnd: false,
			max: DEFAULT_ARCHIVE_PAGE,
		});
		expect(sent.map((stanza) => stanza.getChild('result', MAM)?.attrs)).toEqual([
			{ xmlns: MAM, queryid: 'f27', id: 'm1' },
			{ xmlns: MAM, queryid: 'f27', id: 'm2' },
		]);
		const forwarded = sent[0].getChild('result', MAM)?.getChild('forwarded', 'urn:xmpp:forward:0');
		expect(forwarded?.getChild('delay', 'urn:xmpp:delay')?.attrs.stamp).toBe('2026-12-04T11:00:00.000Z');
		expect(forwarded?.getChild('message')?.attrs).toMatchObject({ from: `${ROOM}/bob`, type: 'groupchat' });
		expect(forwarded?.getChild('message')?.getChildText('body')).toBe('body of m1');
		expect(sent[0].attrs).toMatchObject({ from: ROOM, to: 'alice@remote.tld/pc' });

		const fin = reply.getChild('fin', MAM);
		expect(reply.attrs).toMatchObject({ type: 'result', id: 'q1', from: ROOM, to: 'alice@remote.tld/pc' });
		expect(fin?.attrs.complete).toBe('true');
		expect(fin?.getChild('set')?.getChildText('first')).toBe('m1');
		expect(fin?.getChild('set')?.getChildText('last')).toBe('m2');
	});

	it("keeps each item's label, and leaves out items whose label the requester's server is not cleared for (R7)", async () => {
		const other = LABEL.replace('SECRET', 'UNCLASSIFIED');
		const { room, sent } = setup({
			securityLabelsOn: () => true,
			authorizeDelivery: async ({ securityLabel }) => (securityLabel.toString().includes('SECRET') ? [] : ['remote.tld']),
			archive: async () => ({
				allowed: true,
				messages: [message('s1', { securityLabel: p(LABEL) }), message('u1', { securityLabel: p(other) })],
				complete: false,
			}),
		});

		const reply = await room.answerArchiveQuery(queryIq(''));

		expect(sent.map((stanza) => stanza.getChild('result', MAM)?.attrs.id)).toEqual(['u1']);
		const forwardedMessage = sent[0].getChild('result', MAM)?.getChild('forwarded')?.getChild('message');
		expect(forwardedMessage?.getChild('securitylabel', 'urn:xmpp:sec-label:0')).toBeDefined();
		expect(reply.getChild('fin')?.attrs.complete).toBeUndefined();
	});

	it('answers a refused or unreadable query with the error that names why (R5, R6)', async () => {
		const refusing = setup({ archive: async () => ({ allowed: false, condition: 'forbidden' }) });
		expect(errorOf(await refusing.room.answerArchiveQuery(queryIq('')))).toBe('forbidden');

		const missing = setup({ archive: async () => ({ allowed: false, condition: 'item-not-found' }) });
		expect(errorOf(await missing.room.answerArchiveQuery(queryIq('')))).toBe('item-not-found');

		const any = setup({ archive: jest.fn() });
		expect(errorOf(await any.room.answerArchiveQuery(queryIq(form({ with: 'x@y' }))))).toBe('feature-not-implemented');
		expect(errorOf(await setup().room.answerArchiveQuery(queryIq('')))).toBe('service-unavailable');
	});

	it('gives the filters it supports as a form (R6)', async () => {
		const reply = await setup().room.answerArchiveQuery(queryIq('', 'get'));

		const fields = reply
			.getChild('query', MAM)
			?.getChild('x', 'jabber:x:data')
			?.getChildren('field')
			.map((field) => field.attrs.var);
		expect(fields).toEqual(['FORM_TYPE', 'start', 'end']);
	});

	it('answers queries only to rooms it hosts, and advertises the archive on each room (R5)', async () => {
		const config = resolveConfig({
			domain: 'rc.tld',
			requireTls: false,
			logger: silentLogger,
			delegates: { queryRoomArchive: async () => ({ allowed: true, messages: [], complete: true }) },
		});
		const service = new MucService({ config, events: { emit: () => undefined } as never, logger: silentLogger, send: () => undefined });
		service.createRoom({ roomId: 'team', public: true });

		expect(service.answerArchiveQuery(p(`<iq type='set' id='1' from='a@b/c' to='rc.tld'><query xmlns='${MAM}'/></iq>`))).toBeUndefined();
		expect(errorOf((await service.answerArchiveQuery(queryIq('').attr('to', 'gone@conference.rc.tld'))) as Element)).toBe('item-not-found');
		expect((await service.answerArchiveQuery(queryIq('')))?.getChild('fin', MAM)).toBeDefined();

		const disco = buildDiscoReply(
			p(`<iq type='get' id='d' from='a@b/c' to='${ROOM}'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>`),
			config,
			() => [],
			(roomId) => service.describeRoom(roomId),
		);
		const features = disco
			?.getChild('query')
			?.getChildren('feature')
			.map((feature) => feature.attrs.var);
		expect(features).toContain(MAM);
	});
});

describe('buildArchiveResult (fmn-spiral-6 occupant-id R2)', () => {
	it('carries the occupant id of the author inside the forwarded message', () => {
		const message: MucArchivedMessage = { id: 'm1', nick: 'carol', body: 'hi', ts: new Date('2026-12-10T10:00:00Z') };
		const result = buildArchiveResult({ roomJid: 'team@conference.rc.tld', to: 'alice@remote.tld/pc', message, occupantId: 'occ-1' });
		const forwarded = result.getChild('result')?.getChild('forwarded')?.getChild('message');

		expect(forwarded?.getChild('occupant-id', 'urn:xmpp:occupant-id:0')?.attrs.id).toBe('occ-1');
	});
});
