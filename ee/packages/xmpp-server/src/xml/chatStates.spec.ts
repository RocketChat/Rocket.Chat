import { parse } from 'ltx';
import type Element from 'ltx/lib/Element.js';

import { buildChatState, parseChatState } from './chatStates.js';
import type { ChatState } from './chatStates.js';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const NS = 'http://jabber.org/protocol/chatstates';

describe('buildChatState', () => {
	it.each<ChatState>(['active', 'composing', 'paused', 'inactive', 'gone'])('builds <%s/> in the chat states namespace', (state) => {
		const element = buildChatState(state);
		expect(element.toString()).toBe(`<${state} xmlns="${NS}"/>`);
		expect(parseChatState(p(`<message>${element.toString()}</message>`))).toBe(state);
	});
});

describe('parseChatState', () => {
	it('reads the one chat state a message carries, with or without a body (R3)', () => {
		expect(parseChatState(p(`<message type='chat'><composing xmlns='${NS}'/></message>`))).toBe('composing');
		expect(parseChatState(p(`<message type='chat'><body>hi</body><active xmlns='${NS}'/></message>`))).toBe('active');
	});

	it('reads a chat state declared with a prefix', () => {
		expect(parseChatState(p(`<message xmlns:cs='${NS}'><cs:paused/></message>`))).toBe('paused');
	});

	it('reads no chat state from a stanza carrying two (R3)', () => {
		expect(parseChatState(p(`<message type='chat'><composing xmlns='${NS}'/><paused xmlns='${NS}'/></message>`))).toBeUndefined();
		expect(parseChatState(p(`<message type='chat'><composing xmlns='${NS}'/><composing xmlns='${NS}'/></message>`))).toBeUndefined();
		expect(parseChatState(p(`<message type='chat'><body>hi</body><active xmlns='${NS}'/><gone xmlns='${NS}'/></message>`))).toBeUndefined();
	});

	it('reads nothing from an element outside the namespace or with a name XEP-0085 does not define', () => {
		expect(parseChatState(p(`<message type='chat'><composing/></message>`))).toBeUndefined();
		expect(parseChatState(p(`<message type='chat'><composing xmlns='urn:example'/></message>`))).toBeUndefined();
		expect(parseChatState(p(`<message type='chat'><typing xmlns='${NS}'/></message>`))).toBeUndefined();
	});

	it('ignores an element XEP-0085 does not define beside the one chat state (R3)', () => {
		expect(parseChatState(p(`<message type='chat'><typing xmlns='${NS}'/><composing xmlns='${NS}'/></message>`))).toBe('composing');
	});

	it('reads no chat state nested below the message', () => {
		expect(parseChatState(p(`<message type='chat'><x xmlns='urn:example'><composing xmlns='${NS}'/></x></message>`))).toBeUndefined();
	});
});
