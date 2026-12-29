import { parse } from 'ltx';
import type Element from 'ltx/lib/Element.js';

import { resolveConfig } from '../config.js';
import type { XMPPServerDelegates } from '../config.js';
import type { Logger } from '../logger.js';
import { localUserCapsVer } from '../xml/caps.js';
import { buildDiscoReply, buildUserDiscoReply } from './disco.js';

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

const items = (to: string): Element =>
	parse(
		`<iq type='get' from='alice@remote.tld/pc' to='${to}' id='q1'><query xmlns='http://jabber.org/protocol/disco#items'/></iq>`,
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

	it.each([['alice@rc.tld'], ['alice@rc.tld/phone']])(
		'leaves a query to the user %s unanswered, for buildUserDiscoReply or the router (service-discovery R8)',
		(to) => {
			expect(buildDiscoReply(info(to), config, rooms, describeRoom)).toBeUndefined();
			expect(buildDiscoReply(items(to), config, rooms, describeRoom)).toBeUndefined();
		},
	);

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
});

describe('buildUserDiscoReply', () => {
	const NS_CHATSTATES = 'http://jabber.org/protocol/chatstates';
	const USER_FEATURES = [
		'http://jabber.org/protocol/disco#info',
		'http://jabber.org/protocol/caps',
		NS_CHATSTATES,
		'urn:xmpp:ping',
		'urn:xmpp:message-correct:0',
		'jabber:x:conference',
	];

	// alice's only DM partner is bob@remote.tld; anyone else, or any other user, is refused
	const partners: Record<string, string[]> = { 'alice@rc.tld': ['bob@remote.tld'] };

	const setup = ({ chatStatesEnabled = true, delegates }: { chatStatesEnabled?: boolean; delegates?: XMPPServerDelegates } = {}) => {
		const authorizeUserDisco = jest.fn(async ({ userJid, requesterJid }: { userJid: string; requesterJid: string }) =>
			(partners[userJid] ?? []).includes(requesterJid),
		);
		const logger = { ...silentLogger, error: jest.fn() };
		const userConfig = resolveConfig({
			domain: 'rc.tld',
			requireTls: false,
			logger: silentLogger,
			delegates: delegates ?? { authorizeUserDisco },
		});
		const ask = (from: string, to: string, node?: string, type = 'get'): Promise<Element> | undefined =>
			buildUserDiscoReply(
				parse(
					`<iq type='${type}' from='${from}' to='${to}' id='u1'><query xmlns='http://jabber.org/protocol/disco#info'${node === undefined ? '' : ` node='${node}'`}/></iq>`,
				) as unknown as Element,
				userConfig,
				{ chatStatesEnabled: () => chatStatesEnabled, logger },
			);
		const answer = async (from: string, to: string, node?: string): Promise<Element> => {
			const reply = ask(from, to, node);
			if (!reply) {
				throw new Error(`buildUserDiscoReply left ${to} to buildDiscoReply`);
			}
			return reply;
		};
		return { ask, answer, authorizeUserDisco, logger };
	};

	const errorOf = (reply: Element): string | undefined => reply.getChild('error')?.getChildElements()[0]?.name;

	it("answers disco#info on a local user's bare JID to their DM partner (R6)", async () => {
		const { answer, authorizeUserDisco } = setup();

		const reply = await answer('bob@remote.tld/gajim', 'alice@rc.tld');

		expect(authorizeUserDisco).toHaveBeenCalledWith({ userJid: 'alice@rc.tld', requesterJid: 'bob@remote.tld' });
		expect(reply.attrs).toMatchObject({ type: 'result', id: 'u1', from: 'alice@rc.tld', to: 'bob@remote.tld/gajim' });
		expect(reply.getChild('query')?.attrs.node).toBeUndefined();
		expect(
			reply
				.getChild('query')
				?.getChildren('identity')
				.map((identity) => identity.attrs),
		).toEqual([{ category: 'account', type: 'registered' }]);
		expect(features(reply)).toEqual(USER_FEATURES);
	});

	it('answers service-unavailable to any other requester and for an unknown user (R6)', async () => {
		const { answer, authorizeUserDisco } = setup();

		expect(errorOf(await answer('carol@remote.tld/pc', 'alice@rc.tld'))).toBe('service-unavailable');
		expect(errorOf(await answer('bob@remote.tld/gajim', 'ghost@rc.tld'))).toBe('service-unavailable');
		// A server asking from its own domain, as Openfire does for caps, is refused without asking the delegate
		authorizeUserDisco.mockClear();
		expect(errorOf(await answer('remote.tld', 'alice@rc.tld'))).toBe('service-unavailable');
		expect(authorizeUserDisco).not.toHaveBeenCalled();
	});

	it('answers service-unavailable when no delegate is set or it fails, and logs the failure (R6)', async () => {
		expect(errorOf(await setup({ delegates: {} }).answer('bob@remote.tld/gajim', 'alice@rc.tld'))).toBe('service-unavailable');

		const failing = setup({ delegates: { authorizeUserDisco: () => Promise.reject(new Error('database down')) } });
		expect(errorOf(await failing.answer('bob@remote.tld/gajim', 'alice@rc.tld'))).toBe('service-unavailable');
		expect(failing.logger.error).toHaveBeenCalledTimes(1);
	});

	it('leaves chatstates out of the features while chat states are off (R12)', async () => {
		const { answer } = setup({ chatStatesEnabled: false });

		const reply = await answer('bob@remote.tld/gajim', 'alice@rc.tld');

		expect(features(reply)).toEqual(USER_FEATURES.filter((feature) => feature !== NS_CHATSTATES));
		expect(errorOf(await answer('bob@remote.tld/gajim', 'alice@rc.tld', `https://rocket.chat#${localUserCapsVer(true)}`))).toBe(
			'item-not-found',
		);
		expect((await answer('bob@remote.tld/gajim', 'alice@rc.tld', `https://rocket.chat#${localUserCapsVer(false)}`)).attrs.type).toBe(
			'result',
		);
	});

	it('echoes the caps node with the current ver, and answers item-not-found for any other node (R14)', async () => {
		const { answer } = setup();
		const node = `https://rocket.chat#${localUserCapsVer(true)}`;

		const reply = await answer('bob@remote.tld/gajim', 'alice@rc.tld', node);
		expect(reply.attrs.type).toBe('result');
		expect(reply.getChild('query')?.attrs.node).toBe(node);
		expect(features(reply)).toEqual(USER_FEATURES);

		expect(errorOf(await answer('bob@remote.tld/gajim', 'alice@rc.tld', 'https://rocket.chat#stale'))).toBe('item-not-found');
		expect(errorOf(await answer('bob@remote.tld/gajim', 'alice@rc.tld', 'http://jabber.org/protocol/commands'))).toBe('item-not-found');
		expect(errorOf(await answer('carol@remote.tld/pc', 'alice@rc.tld', node))).toBe('service-unavailable');
	});

	it("leaves a disco#info set on a local user's JID to the router, which answers it service-unavailable (service-discovery R8)", () => {
		const { ask, authorizeUserDisco } = setup();

		expect(ask('bob@remote.tld/gajim', 'alice@rc.tld', undefined, 'set')).toBeUndefined();
		expect(authorizeUserDisco).not.toHaveBeenCalled();
	});

	it("answers service-unavailable on a local user's full JID (R14)", async () => {
		const { answer, authorizeUserDisco } = setup();

		expect(errorOf(await answer('bob@remote.tld/gajim', 'alice@rc.tld/rocketchat'))).toBe('service-unavailable');
		expect(errorOf(await answer('bob@remote.tld/gajim', 'alice@rc.tld/rocketchat', `https://rocket.chat#${localUserCapsVer(true)}`))).toBe(
			'service-unavailable',
		);
		expect(authorizeUserDisco).not.toHaveBeenCalled();
	});

	it('leaves the server domain, the MUC service and its rooms to buildDiscoReply', () => {
		const { ask } = setup();

		expect(ask('bob@remote.tld/gajim', 'rc.tld')).toBeUndefined();
		expect(ask('bob@remote.tld/gajim', 'conference.rc.tld')).toBeUndefined();
		expect(ask('bob@remote.tld/gajim', 'team@conference.rc.tld')).toBeUndefined();
	});
});
