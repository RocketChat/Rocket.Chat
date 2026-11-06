import type Element from 'ltx/lib/Element.js';

import { xml } from './build.js';
import { NS_CHATSTATES } from './namespaces.js';

const CHAT_STATES = ['active', 'composing', 'paused', 'inactive', 'gone'] as const;

export type ChatState = (typeof CHAT_STATES)[number];

const isChatState = (name: string): name is ChatState => (CHAT_STATES as readonly string[]).includes(name);

export function buildChatState(state: ChatState): Element {
	return xml(state, { xmlns: NS_CHATSTATES });
}

/** The chat state a message carries; nothing when it carries none, or more than one (chat-states R3). */
export function parseChatState(message: Element): ChatState | undefined {
	const states = message
		.getChildElements()
		.filter((child) => child.getNS() === NS_CHATSTATES)
		.map((child) => child.getName())
		.filter(isChatState);

	return states.length === 1 ? states[0] : undefined;
}
