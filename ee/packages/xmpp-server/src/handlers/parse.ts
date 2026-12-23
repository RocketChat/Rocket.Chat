import type Element from 'ltx/lib/Element.js';

import type { IncomingChatMessage, IncomingChatState, IncomingPresence } from '../events.js';
import { parseChatState } from '../xml/chatStates.js';
import type { ChatState } from '../xml/chatStates.js';
import { parseReplaceId } from '../xml/correction.js';

const isChatOrNormal = (stanza: Element): boolean => {
	const type = stanza.attrs.type ?? 'normal';
	return type === 'chat' || type === 'normal';
};

/** Parses a `<message>` stanza into a chat message, or `undefined` for non-chat/bodyless messages. */
export function parseChatMessage(stanza: Element): IncomingChatMessage | undefined {
	if (!isChatOrNormal(stanza)) {
		return undefined;
	}

	const body = stanza.getChildText('body');
	if (!body) {
		return undefined;
	}

	const { from, to } = stanza.attrs;
	if (!from || !to) {
		return undefined;
	}

	return {
		from,
		to,
		body,
		id: stanza.attrs.id,
		thread: stanza.getChildText('thread') ?? undefined,
		replaceId: parseReplaceId(stanza),
		chatState: parseChatState(stanza),
		raw: stanza,
	};
}

/** Parses a bodyless `chat` or `normal` message carrying exactly one chat state; `undefined` for any other stanza. */
export function parseChatStateMessage(stanza: Element): IncomingChatState | undefined {
	if (!isChatOrNormal(stanza) || stanza.getChildText('body')) {
		return undefined;
	}

	const { from, to } = stanza.attrs;
	if (!from || !to) {
		return undefined;
	}

	const chatState = parseChatState(stanza);
	if (!chatState) {
		return undefined;
	}

	return { from, to, chatState, raw: stanza };
}

/** A `chat` or `normal` message, with or without a body, as far as it tells whether its sender takes chat states (chat-states R8). */
export type ReceivedMessage = { from: string; to: string; hasBody: boolean; chatState?: ChatState };

/** Parses any `chat` or `normal` message for chat-states R8; `undefined` for any other stanza. */
export function parseReceivedMessage(stanza: Element): ReceivedMessage | undefined {
	if (!isChatOrNormal(stanza)) {
		return undefined;
	}

	const { from, to } = stanza.attrs;
	if (!from || !to) {
		return undefined;
	}

	return { from, to, hasBody: Boolean(stanza.getChildText('body')), chatState: parseChatState(stanza) };
}

const VALID_SHOW = new Set(['away', 'chat', 'dnd', 'xa']);

/** Parses a `<presence>` stanza carrying availability (type absent or `unavailable`). */
export function parseAvailabilityPresence(stanza: Element): IncomingPresence | undefined {
	const { type } = stanza.attrs;
	if (type && type !== 'unavailable') {
		return undefined;
	}

	const { from, to } = stanza.attrs;
	if (!from || !to) {
		return undefined;
	}

	const show = stanza.getChildText('show') ?? undefined;

	return {
		from,
		to,
		availability: type === 'unavailable' ? 'unavailable' : 'available',
		show: show && VALID_SHOW.has(show) ? (show as IncomingPresence['show']) : undefined,
		status: stanza.getChildText('status') ?? undefined,
		raw: stanza,
	};
}

export type PresenceSubscriptionType = 'subscribe' | 'subscribed' | 'unsubscribe' | 'unsubscribed';

export function getSubscriptionType(stanza: Element): PresenceSubscriptionType | undefined {
	const { type } = stanza.attrs;
	if (type === 'subscribe' || type === 'subscribed' || type === 'unsubscribe' || type === 'unsubscribed') {
		return type;
	}
	return undefined;
}
