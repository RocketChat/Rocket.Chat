import { Emitter } from '@rocket.chat/emitter';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element.js';

import { resolveConfig } from '../config.js';
import type { XMPPServerDelegates } from '../config.js';
import type { XMPPServerEventMap } from '../events.js';
import type { ReceivedMessage } from '../handlers/parse.js';
import type { Logger } from '../logger.js';
import { StanzaRouter } from './StanzaRouter.js';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const parseStanza = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const NS_CHATSTATES = 'http://jabber.org/protocol/chatstates';
const NS_STANZAS = 'urn:ietf:params:xml:ns:xmpp-stanzas';

const flush = () => new Promise((resolve) => setImmediate(resolve));

const setup = (delegates?: XMPPServerDelegates) => {
	const events = new Emitter<XMPPServerEventMap>();
	const replies: Element[] = [];
	const captured: Partial<Record<keyof XMPPServerEventMap, unknown>> = {};
	// What reached chat-states R8 and each event, in the order they did
	const sequence: string[] = [];
	const received: ReceivedMessage[] = [];
	(
		[
			'message.received',
			'message.chatState',
			'presence.received',
			'presence.subscriptionRequest',
			'presence.probe',
			'presence.error',
		] as const
	).forEach((type) => {
		events.on(type, (e) => {
			captured[type] = e;
			sequence.push(type);
		});
	});

	const router = new StanzaRouter({
		config: resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger, delegates }),
		events,
		logger: silentLogger,
		reply: (stanza) => replies.push(stanza),
		listPublicRooms: () => [{ jid: 'team@conference.rc.tld', name: 'Team' }],
		chatStatesEnabled: () => true,
		receivedMessage: (message) => {
			received.push(message);
			sequence.push('receivedMessage');
		},
	});

	return { router, replies, captured, received, sequence };
};

describe('StanzaRouter', () => {
	it('emits message.received for a chat message with a body', () => {
		const { router, captured } = setup();
		router.dispatch(parseStanza("<message from='a@x.tld' to='b@rc.tld' type='chat' id='m1'><body>hi</body></message>"));
		expect(captured['message.received']).toMatchObject({ from: 'a@x.tld', to: 'b@rc.tld', body: 'hi', id: 'm1' });
	});

	it('ignores messages without a body', () => {
		const { router, captured } = setup();
		router.dispatch(parseStanza("<message from='a@x.tld' to='b@rc.tld' type='chat'><composing/></message>"));
		expect(captured['message.received']).toBeUndefined();
		expect(captured['message.chatState']).toBeUndefined();
	});

	it('emits a chat state alone as a chat state, never as a message (R4)', () => {
		const { router, captured } = setup();
		router.dispatch(
			parseStanza(`<message from='a@x.tld/pc' to='b@rc.tld' type='chat' id='c1'><composing xmlns='${NS_CHATSTATES}'/></message>`),
		);
		expect(captured['message.chatState']).toMatchObject({ from: 'a@x.tld/pc', to: 'b@rc.tld', chatState: 'composing' });
		expect(captured['message.received']).toBeUndefined();
	});

	it('emits nothing for a bodyless message carrying two chat states (R3)', () => {
		const { router, captured } = setup();
		router.dispatch(
			parseStanza(
				`<message from='a@x.tld' to='b@rc.tld' type='chat'><composing xmlns='${NS_CHATSTATES}'/><paused xmlns='${NS_CHATSTATES}'/></message>`,
			),
		);
		expect(captured['message.chatState']).toBeUndefined();
		expect(captured['message.received']).toBeUndefined();
	});

	it('carries the chat state of a message with a body on message.received only (R3, R4)', () => {
		const { router, captured } = setup();
		router.dispatch(
			parseStanza(`<message from='a@x.tld' to='b@rc.tld' type='chat'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`),
		);
		expect(captured['message.received']).toMatchObject({ body: 'hi', chatState: 'active' });
		expect(captured['message.chatState']).toBeUndefined();
	});

	it('tells chat states of every chat or normal message, with or without a body, before emitting it (R8)', () => {
		const { router, received, sequence } = setup();
		router.dispatch(parseStanza("<message from='a@x.tld/pc' to='b@rc.tld' type='chat'><body>hi</body></message>"));
		router.dispatch(parseStanza(`<message from='a@x.tld/pc' to='b@rc.tld'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`));
		router.dispatch(parseStanza(`<message from='a@x.tld/pc' to='b@rc.tld' type='chat'><paused xmlns='${NS_CHATSTATES}'/></message>`));
		router.dispatch(
			parseStanza("<message from='a@x.tld/pc' to='b@rc.tld' type='chat'><received xmlns='urn:xmpp:receipts' id='m1'/></message>"),
		);

		expect(received).toEqual([
			{ from: 'a@x.tld/pc', to: 'b@rc.tld', hasBody: true, chatState: undefined },
			{ from: 'a@x.tld/pc', to: 'b@rc.tld', hasBody: true, chatState: 'active' },
			{ from: 'a@x.tld/pc', to: 'b@rc.tld', hasBody: false, chatState: 'paused' },
			{ from: 'a@x.tld/pc', to: 'b@rc.tld', hasBody: false, chatState: undefined },
		]);
		expect(sequence).toEqual([
			'receivedMessage',
			'message.received',
			'receivedMessage',
			'message.received',
			'receivedMessage',
			'message.chatState',
			'receivedMessage',
		]);
	});

	it('tells chat states nothing of a groupchat, headline or error message (R8)', () => {
		const { router, received } = setup();
		for (const type of ['groupchat', 'headline', 'error']) {
			router.dispatch(parseStanza(`<message from='a@x.tld/pc' to='b@rc.tld' type='${type}'><body>hi</body></message>`));
		}
		expect(received).toEqual([]);
	});

	it('emits presence.received for availability presence', () => {
		const { router, captured } = setup();
		router.dispatch(parseStanza("<presence from='a@x.tld' to='b@rc.tld'><show>away</show></presence>"));
		expect(captured['presence.received']).toMatchObject({ from: 'a@x.tld', to: 'b@rc.tld', availability: 'available', show: 'away' });
	});

	it('emits presence.subscriptionRequest for subscribe', () => {
		const { router, captured } = setup();
		router.dispatch(parseStanza("<presence from='a@x.tld' to='b@rc.tld' type='subscribe'/>"));
		expect(captured['presence.subscriptionRequest']).toEqual({ from: 'a@x.tld', to: 'b@rc.tld' });
	});

	it("puts a probe's id on presence.probe, and none when the probe has none (presence R8)", () => {
		const { router, captured } = setup();

		router.dispatch(parseStanza("<presence from='a@x.tld/pc' to='b@rc.tld' type='probe' id='p1'/>"));
		expect(captured['presence.probe']).toEqual({ from: 'a@x.tld/pc', to: 'b@rc.tld', id: 'p1' });

		router.dispatch(parseStanza("<presence from='a@x.tld' to='b@rc.tld/pc' type='probe'/>"));
		expect(captured['presence.probe']).toEqual({ from: 'a@x.tld', to: 'b@rc.tld/pc' });
	});

	it('emits presence.error for an error presence, with its condition, never presence.received (R3)', () => {
		const { router, captured, sequence } = setup();

		router.dispatch(
			parseStanza(
				`<presence from='a@x.tld' to='b@rc.tld' type='error'><error type='cancel'><remote-server-not-found xmlns='${NS_STANZAS}'/><text xmlns='${NS_STANZAS}'>gone</text></error></presence>`,
			),
		);
		expect(captured['presence.error']).toMatchObject({ from: 'a@x.tld', to: 'b@rc.tld', condition: 'remote-server-not-found' });

		router.dispatch(parseStanza("<presence from='a@x.tld/pc' to='b@rc.tld' type='error'/>"));
		expect(captured['presence.error']).toMatchObject({ from: 'a@x.tld/pc', to: 'b@rc.tld', condition: 'undefined-condition' });

		// A condition under a namespace prefix is still named by its local name
		router.dispatch(
			parseStanza(
				`<presence from='a@x.tld' to='b@rc.tld' type='error'><error type='cancel'><s:service-unavailable xmlns:s='${NS_STANZAS}'/></error></presence>`,
			),
		);
		expect(captured['presence.error']).toMatchObject({ from: 'a@x.tld', condition: 'service-unavailable' });

		expect(sequence).toEqual(['presence.error', 'presence.error', 'presence.error']);
	});

	it('replies to XEP-0199 ping with an empty result', () => {
		const { router, replies } = setup();
		router.dispatch(parseStanza("<iq from='peer.tld' to='rc.tld' type='get' id='p1'><ping xmlns='urn:xmpp:ping'/></iq>"));
		expect(replies).toHaveLength(1);
		expect(replies[0].attrs).toMatchObject({ type: 'result', id: 'p1', to: 'peer.tld', from: 'rc.tld' });
		expect(replies[0].children).toHaveLength(0);
	});

	it('answers disco#info on the server domain with server identity', () => {
		const { router, replies } = setup();
		router.dispatch(
			parseStanza("<iq from='peer.tld' to='rc.tld' type='get' id='d1'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>"),
		);
		const query = replies[0].getChild('query');
		expect(query?.getChild('identity')?.attrs.category).toBe('server');
		expect(query?.getChildren('feature').some((f) => f.attrs.var === 'urn:xmpp:ping')).toBe(true);
	});

	it('answers disco#items on the MUC domain with hosted rooms', () => {
		const { router, replies } = setup();
		router.dispatch(
			parseStanza(
				"<iq from='peer.tld' to='conference.rc.tld' type='get' id='d2'><query xmlns='http://jabber.org/protocol/disco#items'/></iq>",
			),
		);
		const items = replies[0].getChild('query')?.getChildren('item');
		expect(items?.[0].attrs.jid).toBe('team@conference.rc.tld');
	});

	it('returns service-unavailable for unknown IQ get', () => {
		const { router, replies } = setup();
		router.dispatch(parseStanza("<iq from='peer.tld' to='rc.tld' type='get' id='u1'><foo xmlns='urn:example:unknown'/></iq>"));
		expect(replies[0].attrs.type).toBe('error');
		expect(replies[0].getChild('error')?.getChild('service-unavailable')).toBeDefined();
	});

	it('answers disco on a user JID with service-unavailable without authorizeUserDisco (service-discovery R8)', async () => {
		const { router, replies } = setup();
		router.dispatch(
			parseStanza(
				"<iq from='a@peer.tld/pc' to='alice@rc.tld' type='get' id='d1'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>",
			),
		);
		router.dispatch(
			parseStanza(
				"<iq from='a@peer.tld/pc' to='alice@rc.tld' type='get' id='d2'><query xmlns='http://jabber.org/protocol/disco#items'/></iq>",
			),
		);
		await flush();

		expect(replies.map((reply) => [reply.attrs.id, reply.getChild('error')?.getChild('service-unavailable') !== undefined])).toEqual(
			expect.arrayContaining([
				['d1', true],
				['d2', true],
			]),
		);
	});

	it("answers disco#info on a local user's bare JID once authorizeUserDisco allows the requester (R6)", async () => {
		const { router, replies } = setup({ authorizeUserDisco: async () => true });
		router.dispatch(
			parseStanza(
				"<iq from='a@peer.tld/pc' to='alice@rc.tld' type='get' id='d1'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>",
			),
		);
		expect(replies).toHaveLength(0);

		await flush();
		expect(replies).toHaveLength(1);
		expect(replies[0].attrs).toMatchObject({ type: 'result', id: 'd1', from: 'alice@rc.tld', to: 'a@peer.tld/pc' });
		expect(replies[0].getChild('query')?.getChild('identity')?.attrs).toMatchObject({ category: 'account', type: 'registered' });
	});

	it('routes MUC-addressed stanzas to the MUC handler', () => {
		const events = new Emitter<XMPPServerEventMap>();
		const handled: Element[] = [];
		const router = new StanzaRouter({
			config: resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger }),
			events,
			logger: silentLogger,
			reply: () => undefined,
			listPublicRooms: () => [],
			chatStatesEnabled: () => true,
			receivedMessage: () => undefined,
			handleMucStanza: (stanza) => {
				handled.push(stanza);
				return true;
			},
		});

		router.dispatch(
			parseStanza("<presence from='a@x.tld/pc' to='team@conference.rc.tld/nick'><x xmlns='http://jabber.org/protocol/muc'/></presence>"),
		);
		expect(handled).toHaveLength(1);
	});
});
