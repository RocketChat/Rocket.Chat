import { Emitter } from '@rocket.chat/emitter';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { resolveConfig } from '../config';
import type { XMPPServerEventMap } from '../events';
import { IqRegistry } from '../iq/IqRegistry';
import type { Logger } from '../logger';
import { StanzaRouter } from './StanzaRouter';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const p = (s: string): Element => parse(s) as unknown as Element;

const flush = () => new Promise((resolve) => setImmediate(resolve));

const FILE_TRANSFER_NAMESPACES = [
	'urn:xmpp:jingle:1',
	'urn:xmpp:jingle:apps:file-transfer:5',
	'http://jabber.org/protocol/si',
	'http://jabber.org/protocol/si/profile/file-transfer',
	'http://jabber.org/protocol/ibb',
	'http://jabber.org/protocol/bytestreams',
	'jabber:iq:oob',
	'jabber:x:oob',
	'urn:xmpp:http:upload:0',
];

const setup = () => {
	const events = new Emitter<XMPPServerEventMap>();
	const replies: Element[] = [];
	const received: XMPPServerEventMap['message.received'][] = [];
	events.on('message.received', (message) => received.push(message));
	const router = new StanzaRouter({
		config: resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger }),
		events,
		logger: silentLogger,
		reply: (stanza) => replies.push(stanza),
		listPublicRooms: () => [],
		describeRoom: (roomId) => (roomId === 'team' ? { roomId, public: true } : undefined),
		iq: new IqRegistry(),
	});
	return { router, replies, received };
};

describe('file transfers (fmn-spiral-6 file-transfer)', () => {
	it.each([
		['a Jingle file offer', "<jingle xmlns='urn:xmpp:jingle:1' action='session-initiate' sid='s1'/>"],
		[
			'a stream initiation offer',
			"<si xmlns='http://jabber.org/protocol/si' id='s1' profile='http://jabber.org/protocol/si/profile/file-transfer'/>",
		],
		['an in-band bytestream', "<open xmlns='http://jabber.org/protocol/ibb' sid='s1' block-size='4096'/>"],
		['a SOCKS5 bytestream', "<query xmlns='http://jabber.org/protocol/bytestreams' sid='s1'/>"],
		['an out-of-band IQ', "<query xmlns='jabber:iq:oob'><url>https://remote.tld/f</url></query>"],
		['an upload slot request', "<request xmlns='urn:xmpp:http:upload:0' filename='f.pdf' size='1'/>"],
	])('refuses %s to a local user (R1)', async (_, offer) => {
		const { router, replies } = setup();
		router.dispatch(p(`<iq type='set' id='f1' from='alice@remote.tld/pc' to='bob@rc.tld/x'>${offer}</iq>`));
		await flush();

		expect(replies).toHaveLength(1);
		expect(replies[0].attrs).toMatchObject({ type: 'error', id: 'f1', to: 'alice@remote.tld/pc' });
		expect(replies[0].getChild('error')?.getChild('service-unavailable')).toBeDefined();
	});

	it('hands on only the text of a message that carries an out-of-band file (R2)', () => {
		const { router, received } = setup();
		router.dispatch(
			p(
				"<message type='chat' id='m1' from='alice@remote.tld/pc' to='bob@rc.tld'><body>report</body><x xmlns='jabber:x:oob'><url>https://remote.tld/report.pdf</url></x></message>",
			),
		);

		expect(received).toHaveLength(1);
		expect(received[0]).toEqual(expect.objectContaining({ body: 'report' }));
		expect(Object.keys(received[0]).sort()).toEqual(['body', 'from', 'id', 'raw', 'replaceId', 'retractId', 'securityLabel', 'thread', 'to']);
	});

	it.each([
		['the server', 'rc.tld'],
		['the MUC service', 'conference.rc.tld'],
		['a hosted room', 'team@conference.rc.tld'],
	])('advertises no file transfer feature on %s (R3)', async (_, to) => {
		const { router, replies } = setup();
		router.dispatch(p(`<iq type='get' id='d1' from='remote.tld' to='${to}'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>`));
		await flush();

		const features =
			replies[0]
				.getChild('query')
				?.getChildren('feature')
				.map((feature) => feature.attrs.var) ?? [];
		expect(features.length).toBeGreaterThan(0);
		expect(features.filter((feature) => FILE_TRANSFER_NAMESPACES.includes(feature))).toEqual([]);
	});
});
