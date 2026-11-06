import { parse } from 'ltx';
import type Element from 'ltx/lib/Element.js';

import { getSubscriptionType, parseAvailabilityPresence, parseChatMessage, parseChatStateMessage, parseReceivedMessage } from './parse.js';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const NS_CHATSTATES = 'http://jabber.org/protocol/chatstates';

describe('parseChatMessage', () => {
	it('parses body, thread and id', () => {
		const message = parseChatMessage(p("<message from='a@x' to='b@y' type='chat' id='1'><body>hi</body><thread>t1</thread></message>"));
		expect(message).toMatchObject({ from: 'a@x', to: 'b@y', body: 'hi', id: '1', thread: 't1' });
	});

	it('treats a typeless message with a body as chat', () => {
		expect(parseChatMessage(p("<message from='a@x' to='b@y'><body>hi</body></message>"))?.body).toBe('hi');
	});

	it('returns undefined for groupchat, error, and bodyless messages', () => {
		expect(parseChatMessage(p("<message from='a@x' to='b@y' type='groupchat'><body>hi</body></message>"))).toBeUndefined();
		expect(parseChatMessage(p("<message from='a@x' to='b@y' type='error'><body>hi</body></message>"))).toBeUndefined();
		expect(parseChatMessage(p("<message from='a@x' to='b@y' type='chat'><composing/></message>"))).toBeUndefined();
	});

	it('captures a XEP-0308 correction id', () => {
		const message = parseChatMessage(
			p("<message from='a@x' to='b@y' type='chat'><body>fixed</body><replace id='old1' xmlns='urn:xmpp:message-correct:0'/></message>"),
		);
		expect(message?.replaceId).toBe('old1');
	});

	it('carries the chat state of a message with a body, and none when it carries two (R3)', () => {
		expect(
			parseChatMessage(p(`<message from='a@x' to='b@y' type='chat'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`))
				?.chatState,
		).toBe('active');
		expect(parseChatMessage(p("<message from='a@x' to='b@y' type='chat'><body>hi</body></message>"))?.chatState).toBeUndefined();

		const twoStates = parseChatMessage(
			p(
				`<message from='a@x' to='b@y' type='chat'><body>hi</body><active xmlns='${NS_CHATSTATES}'/><paused xmlns='${NS_CHATSTATES}'/></message>`,
			),
		);
		expect(twoStates?.body).toBe('hi');
		expect(twoStates?.chatState).toBeUndefined();
	});
});

describe('parseChatStateMessage', () => {
	it.each(["type='chat'", "type='normal'", ''])('parses a bodyless message (%s) carrying one chat state (R4)', (type) => {
		const chatState = parseChatStateMessage(p(`<message from='a@x/pc' to='b@y' ${type}><composing xmlns='${NS_CHATSTATES}'/></message>`));
		expect(chatState).toMatchObject({ from: 'a@x/pc', to: 'b@y', chatState: 'composing' });
	});

	it('takes an empty body for no body (R4)', () => {
		expect(
			parseChatStateMessage(p(`<message from='a@x' to='b@y' type='chat'><body/><paused xmlns='${NS_CHATSTATES}'/></message>`))?.chatState,
		).toBe('paused');
	});

	it('returns undefined for a message with a body, which parseChatMessage reads (R4)', () => {
		expect(
			parseChatStateMessage(p(`<message from='a@x' to='b@y' type='chat'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`)),
		).toBeUndefined();
	});

	it('returns undefined for a bodyless message carrying two chat states (R3)', () => {
		expect(
			parseChatStateMessage(
				p(`<message from='a@x' to='b@y' type='chat'><composing xmlns='${NS_CHATSTATES}'/><paused xmlns='${NS_CHATSTATES}'/></message>`),
			),
		).toBeUndefined();
	});

	it('returns undefined for groupchat, error, a message without from or to, and a bodyless message without a chat state (R3)', () => {
		expect(
			parseChatStateMessage(p(`<message from='a@x' to='b@y' type='groupchat'><composing xmlns='${NS_CHATSTATES}'/></message>`)),
		).toBeUndefined();
		expect(
			parseChatStateMessage(p(`<message from='a@x' to='b@y' type='error'><composing xmlns='${NS_CHATSTATES}'/></message>`)),
		).toBeUndefined();
		expect(parseChatStateMessage(p(`<message to='b@y' type='chat'><composing xmlns='${NS_CHATSTATES}'/></message>`))).toBeUndefined();
		expect(parseChatStateMessage(p(`<message from='a@x' type='chat'><composing xmlns='${NS_CHATSTATES}'/></message>`))).toBeUndefined();
		expect(parseChatStateMessage(p("<message from='a@x' to='b@y' type='chat'><composing/></message>"))).toBeUndefined();
	});
});

describe('parseReceivedMessage', () => {
	it('reads every chat or normal message, with or without a body or a chat state (R8)', () => {
		expect(parseReceivedMessage(p("<message from='a@x/pc' to='b@y' type='chat'><body>hi</body></message>"))).toEqual({
			from: 'a@x/pc',
			to: 'b@y',
			hasBody: true,
			chatState: undefined,
		});
		expect(
			parseReceivedMessage(p(`<message from='a@x' to='b@y' type='normal'><body>hi</body><active xmlns='${NS_CHATSTATES}'/></message>`)),
		).toMatchObject({ hasBody: true, chatState: 'active' });
		expect(parseReceivedMessage(p(`<message from='a@x' to='b@y'><composing xmlns='${NS_CHATSTATES}'/></message>`))).toMatchObject({
			hasBody: false,
			chatState: 'composing',
		});
		expect(
			parseReceivedMessage(p("<message from='a@x' to='b@y' type='chat'><displayed xmlns='urn:xmpp:chat-markers:0' id='m1'/></message>")),
		).toMatchObject({ hasBody: false, chatState: undefined });
	});

	it('takes an empty body for no body, and two chat states for none (R3, R8)', () => {
		expect(
			parseReceivedMessage(
				p(
					`<message from='a@x' to='b@y' type='chat'><body/><composing xmlns='${NS_CHATSTATES}'/><paused xmlns='${NS_CHATSTATES}'/></message>`,
				),
			),
		).toMatchObject({ hasBody: false, chatState: undefined });
	});

	it('returns undefined for groupchat, headline, error, and a message without from or to (R8)', () => {
		expect(parseReceivedMessage(p("<message from='a@x' to='b@y' type='groupchat'><body>hi</body></message>"))).toBeUndefined();
		expect(parseReceivedMessage(p("<message from='a@x' to='b@y' type='headline'><body>hi</body></message>"))).toBeUndefined();
		expect(parseReceivedMessage(p("<message from='a@x' to='b@y' type='error'><body>hi</body></message>"))).toBeUndefined();
		expect(parseReceivedMessage(p("<message to='b@y' type='chat'><body>hi</body></message>"))).toBeUndefined();
		expect(parseReceivedMessage(p("<message from='a@x' type='chat'><body>hi</body></message>"))).toBeUndefined();
	});
});

describe('parseAvailabilityPresence', () => {
	it('parses available presence with show/status', () => {
		const presence = parseAvailabilityPresence(p("<presence from='a@x' to='b@y'><show>dnd</show><status>busy</status></presence>"));
		expect(presence).toMatchObject({ availability: 'available', show: 'dnd', status: 'busy' });
	});

	it('parses unavailable presence', () => {
		expect(parseAvailabilityPresence(p("<presence from='a@x' to='b@y' type='unavailable'/>"))?.availability).toBe('unavailable');
	});

	it('drops invalid show values', () => {
		expect(parseAvailabilityPresence(p("<presence from='a@x' to='b@y'><show>bogus</show></presence>"))?.show).toBeUndefined();
	});

	it('returns undefined for subscription presence', () => {
		expect(parseAvailabilityPresence(p("<presence from='a@x' to='b@y' type='subscribe'/>"))).toBeUndefined();
	});
});

describe('getSubscriptionType', () => {
	it.each(['subscribe', 'subscribed', 'unsubscribe', 'unsubscribed'] as const)('recognizes %s', (type) => {
		expect(getSubscriptionType(p(`<presence from='a@x' to='b@y' type='${type}'/>`))).toBe(type);
	});

	it('returns undefined for availability presence', () => {
		expect(getSubscriptionType(p("<presence from='a@x' to='b@y'/>"))).toBeUndefined();
	});
});
