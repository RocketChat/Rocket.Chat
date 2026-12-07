import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { CAPS_NODE, capsVerification } from './caps';
import { buildDiscoReply, buildServerCaps } from './disco';
import { resolveConfig } from '../config';
import type { Logger } from '../logger';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const config = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger });
const rooms = () => [{ jid: 'team@conference.rc.tld', name: 'Team' }];
const hosted: Record<string, boolean> = { team: true, secret: false };
const describeRoom = (roomId: string) => (roomId in hosted ? { roomId, public: hosted[roomId] } : undefined);

const info = (to: string): Element =>
	parse(
		`<iq type='get' from='alice@remote.tld/pc' to='${to}' id='q1'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>`,
	) as unknown as Element;

const features = (reply: Element | undefined): string[] =>
	reply
		?.getChild('query')
		?.getChildren('feature')
		.map((f) => f.attrs.var as string) ?? [];

describe('buildDiscoReply', () => {
	it('describes the server domain as a server', () => {
		const reply = buildDiscoReply(info('rc.tld'), config, rooms, describeRoom);
		expect(reply?.getChild('query')?.getChild('identity')?.attrs).toMatchObject({ category: 'server', type: 'im' });
	});

	it('describes the MUC subdomain as a conference service', () => {
		const reply = buildDiscoReply(info('conference.rc.tld'), config, rooms, describeRoom);
		expect(reply?.getChild('query')?.getChild('identity')?.attrs).toMatchObject({ category: 'conference', type: 'text' });
	});

	// A room JID must not be described as the server it lives on
	it('describes a hosted room as a joinable groupchat', () => {
		const reply = buildDiscoReply(info('team@conference.rc.tld'), config, rooms, describeRoom);

		expect(reply?.attrs.type).toBe('result');
		expect(reply?.getChild('query')?.getChild('identity')?.attrs).toMatchObject({ category: 'conference', type: 'text' });
		expect(features(reply)).toEqual(expect.arrayContaining(['http://jabber.org/protocol/muc', 'muc_public', 'muc_open']));
	});

	it('marks a private room as members-only and hidden', () => {
		const reply = buildDiscoReply(info('secret@conference.rc.tld'), config, rooms, describeRoom);
		expect(features(reply)).toEqual(expect.arrayContaining(['muc_hidden', 'muc_membersonly']));
	});

	it('answers item-not-found for a room we do not host', () => {
		const reply = buildDiscoReply(info('ghost@conference.rc.tld'), config, rooms, describeRoom);
		expect(reply?.attrs.type).toBe('error');
		expect(reply?.getChild('error')?.getChild('item-not-found')).toBeDefined();
	});

	it.each([['alice@rc.tld'], ['alice@rc.tld/phone']])('leaves a query to the user %s unanswered, for the router to refuse (R8)', (to) => {
		expect(buildDiscoReply(info(to), config, rooms, describeRoom)).toBeUndefined();
	});

	it('lists on the service the rooms its provider returns', () => {
		const items = parse(
			"<iq type='get' from='alice@remote.tld/pc' to='conference.rc.tld' id='q2'><query xmlns='http://jabber.org/protocol/disco#items'/></iq>",
		) as unknown as Element;

		const reply = buildDiscoReply(items, config, rooms, describeRoom);
		expect(
			reply
				?.getChild('query')
				?.getChildren('item')
				.map((i) => i.attrs.jid),
		).toEqual(['team@conference.rc.tld']);
	});

	describe('security labels', () => {
		const labelled = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger, securityLabelsOn: () => true });

		it.each(['rc.tld', 'conference.rc.tld', 'team@conference.rc.tld'])(
			'advertises urn:xmpp:sec-label:0 on %s while labels are on (security-labels R19)',
			(to) => {
				expect(features(buildDiscoReply(info(to), labelled, rooms, describeRoom))).toEqual(
					expect.arrayContaining(['urn:xmpp:sec-label:0', 'urn:xmpp:sec-label:catalog:2']),
				);
				expect(features(buildDiscoReply(info(to), config, rooms, describeRoom))).not.toContain('urn:xmpp:sec-label:0');
				expect(features(buildDiscoReply(info(to), config, rooms, describeRoom))).not.toContain('urn:xmpp:sec-label:catalog:2');
			},
		);
	});

	describe('entity capabilities (fmn-spiral-6 info-handlers)', () => {
		const nodeInfo = (to: string, node: string): Element =>
			parse(
				`<iq type='get' from='remote.tld' to='${to}' id='q3'><query xmlns='http://jabber.org/protocol/disco#info' node='${node}'/></iq>`,
			) as unknown as Element;

		it('advertises caps support on the server domain (R6)', () => {
			expect(features(buildDiscoReply(info('rc.tld'), config, rooms, describeRoom))).toContain('http://jabber.org/protocol/caps');
		});

		it('names the server domain answer with the capabilities it advertises (R6)', () => {
			const plain = buildDiscoReply(info('rc.tld'), config, rooms, describeRoom)?.getChild('query') as Element;
			expect(buildServerCaps(config).attrs.ver).toBe(capsVerification(plain));
		});

		it('changes the capabilities when the features change (R6)', () => {
			const labelled = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger, securityLabelsOn: () => true });
			expect(buildServerCaps(labelled).attrs.ver).not.toBe(buildServerCaps(config).attrs.ver);
		});

		it('answers the caps node on the server domain with its disco#info, the node echoed (R7)', () => {
			const node = `${CAPS_NODE}#${buildServerCaps(config).attrs.ver}`;
			const reply = buildDiscoReply(nodeInfo('rc.tld', node), config, rooms, describeRoom);
			expect(reply?.attrs.type).toBe('result');
			expect(reply?.getChild('query')?.attrs.node).toBe(node);
			expect(features(reply)).toEqual(features(buildDiscoReply(info('rc.tld'), config, rooms, describeRoom)));
		});

		it.each([[`${CAPS_NODE}#stale=`], ['http://example.com/other']])('answers item-not-found for any other node %s (R7)', (node) => {
			const reply = buildDiscoReply(nodeInfo('rc.tld', node), config, rooms, describeRoom);
			expect(reply?.attrs.type).toBe('error');
			expect(reply?.getChild('error')?.getChild('item-not-found')).toBeDefined();
		});
	});
});
