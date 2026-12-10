import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { CAPS_NODE, capsVerification } from './caps';
import { buildDiscoReply, buildServerCaps } from './disco';
import type { MucRoomDescription } from './disco';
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

	it('advertises message retraction on the server and in a hosted room (fmn-spiral-6 message-retraction R1)', () => {
		for (const to of ['rc.tld', 'team@conference.rc.tld']) {
			expect(features(buildDiscoReply(info(to), config, rooms, describeRoom))).toContain('urn:xmpp:message-retract:1');
		}
	});

	it('advertises stanza ids and occupant ids in a hosted room, which clients need to retract there (fmn-spiral-6 occupant-id R1)', () => {
		expect(features(buildDiscoReply(info('team@conference.rc.tld'), config, rooms, describeRoom))).toEqual(
			expect.arrayContaining(['urn:xmpp:sid:0', 'urn:xmpp:occupant-id:0']),
		);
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

	describe('extended room information (fmn-spiral-6 server-info)', () => {
		const room = { roomId: 'ops', subject: 'Readiness', description: 'Operations room', occupants: ['bob@rc.tld', 'alice@remote.tld'] };
		const infoFrom = (from: string, to: string): Element =>
			parse(
				`<iq type='get' from='${from}' to='${to}' id='q4'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>`,
			) as unknown as Element;
		const roomInfo = (reply: Element | undefined): Record<string, string[]> | undefined => {
			const form = reply?.getChild('query')?.getChild('x', 'jabber:x:data');
			return (
				form &&
				Object.fromEntries(
					form.getChildren('field').map((field) => [field.attrs.var, field.getChildren('value').map((value) => value.getText())]),
				)
			);
		};
		const roomWith = (overrides: Partial<MucRoomDescription>) => () => ({ ...room, public: true, ...overrides });

		it("gives a public room's description, subject, occupant count and that occupants may not change the subject (R1)", () => {
			expect(roomInfo(buildDiscoReply(infoFrom('carol@remote.tld/pc', 'ops@conference.rc.tld'), config, rooms, roomWith({})))).toEqual({
				'FORM_TYPE': ['http://jabber.org/protocol/muc#roominfo'],
				'muc#roominfo_description': ['Operations room'],
				'muc#roominfo_subject': ['Readiness'],
				'muc#roomconfig_changesubject': ['0'],
				'muc#roominfo_occupants': ['2'],
			});
		});

		it('leaves out a description or subject the room does not have (R1)', () => {
			const info = roomInfo(
				buildDiscoReply(
					infoFrom('carol@remote.tld/pc', 'ops@conference.rc.tld'),
					config,
					rooms,
					roomWith({ subject: '', description: undefined }),
				),
			);
			expect(info).not.toHaveProperty(['muc#roominfo_subject']);
			expect(info).not.toHaveProperty(['muc#roominfo_description']);
		});

		it('gives a hidden room no extended information unless the requester occupies it (R2)', () => {
			const hidden = roomWith({ public: false });
			expect(roomInfo(buildDiscoReply(infoFrom('carol@remote.tld/pc', 'ops@conference.rc.tld'), config, rooms, hidden))).toBeUndefined();
			expect(roomInfo(buildDiscoReply(infoFrom('alice@remote.tld/pc', 'ops@conference.rc.tld'), config, rooms, hidden))).toMatchObject({
				'muc#roominfo_occupants': ['2'],
			});
		});

		it('leaves out the subject and description of a room whose subject is labelled (R3)', () => {
			const info = roomInfo(
				buildDiscoReply(infoFrom('alice@remote.tld/pc', 'ops@conference.rc.tld'), config, rooms, roomWith({ subjectLabelled: true })),
			);
			expect(info).not.toHaveProperty(['muc#roominfo_subject']);
			expect(info).not.toHaveProperty(['muc#roominfo_description']);
			expect(info).toMatchObject({ 'muc#roominfo_occupants': ['2'] });
		});
	});

	describe('contact addresses (fmn-spiral-6 server-info)', () => {
		const withInfo = (serverInfo: Record<string, string>) =>
			resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger, serverInfo: () => serverInfo });
		const serverInfoOf = (reply: Element | undefined): Record<string, string[]> | undefined => {
			const form = reply
				?.getChild('query')
				?.getChildren('x', 'jabber:x:data')
				.find((x) => x.getChildren('field').some((field) => field.getChildText('value') === 'http://jabber.org/network/serverinfo'));
			return (
				form &&
				Object.fromEntries(
					form.getChildren('field').map((field) => [field.attrs.var, field.getChildren('value').map((value) => value.getText())]),
				)
			);
		};

		it('publishes the location, registration address and information address on the server domain (R4)', () => {
			const config = withInfo({
				location: ' Brussels, BE ',
				registrationUrl: 'https://rc.tld/register',
				informationUrl: 'https://rc.tld/about',
			});
			expect(serverInfoOf(buildDiscoReply(info('rc.tld'), config, rooms, describeRoom))).toEqual({
				'FORM_TYPE': ['http://jabber.org/network/serverinfo'],
				'support-addresses': ['https://rc.tld/about'],
				'{https://rocket.chat/xmpp/serverinfo}location': ['Brussels, BE'],
				'{https://rocket.chat/xmpp/serverinfo}registration': ['https://rc.tld/register'],
			});
		});

		it('publishes only the settings that are set, and no form when none is (R5)', () => {
			expect(serverInfoOf(buildDiscoReply(info('rc.tld'), withInfo({ location: 'Brussels, BE' }), rooms, describeRoom))).toEqual({
				'FORM_TYPE': ['http://jabber.org/network/serverinfo'],
				'{https://rocket.chat/xmpp/serverinfo}location': ['Brussels, BE'],
			});
			expect(serverInfoOf(buildDiscoReply(info('rc.tld'), withInfo({ location: ' ' }), rooms, describeRoom))).toBeUndefined();
			expect(serverInfoOf(buildDiscoReply(info('rc.tld'), config, rooms, describeRoom))).toBeUndefined();
		});

		it('publishes nothing on the MUC domain (R4)', () => {
			const config = withInfo({ location: 'Brussels, BE' });
			expect(serverInfoOf(buildDiscoReply(info('conference.rc.tld'), config, rooms, describeRoom))).toBeUndefined();
		});

		it('counts the published form in the capabilities (R4; info-handlers R6)', () => {
			expect(buildServerCaps(withInfo({ location: 'Brussels, BE' })).attrs.ver).not.toBe(buildServerCaps(config).attrs.ver);
		});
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
