import { NS, bare } from './stanza.js';
import type { Stanza } from './stanza.js';

export type Predicate = (stanza: Stanza) => boolean;

const matchesJid = (actual: string | undefined, expected: string): boolean =>
	expected.includes('/') ? actual?.toLowerCase() === expected.toLowerCase() : bare(actual) === bare(expected);

export const isPresenceFrom =
	(from: string): Predicate =>
	(stanza) =>
		stanza.name === 'presence' && matchesJid(stanza.attrs.from, from);

export const statusCodes = (stanza: Stanza): string[] =>
	stanza
		.getChild('x', NS.mucUser)
		?.getChildren('status')
		.map((status: Stanza) => status.attrs.code as string) ?? [];

/** A room's presence for our own occupant (status 110), which completes a join. */
export const isMucSelfPresence =
	(roomJid: string): Predicate =>
	(stanza) =>
		stanza.name === 'presence' &&
		bare(stanza.attrs.from) === bare(roomJid) &&
		stanza.attrs.type !== 'error' &&
		statusCodes(stanza).includes('110');

export const isOccupantPresence =
	(roomJid: string, nick: string, { type }: { type?: 'unavailable' } = {}): Predicate =>
	(stanza) =>
		isPresenceFrom(`${roomJid}/${nick}`)(stanza) && stanza.attrs.type === type;

export const isChat =
	({ from, body }: { from: string; body?: string }): Predicate =>
	(stanza) =>
		stanza.name === 'message' &&
		stanza.attrs.type !== 'groupchat' &&
		stanza.attrs.type !== 'error' &&
		matchesJid(stanza.attrs.from, from) &&
		(body === undefined || stanza.getChildText('body') === body);

const CHAT_STATES = ['active', 'composing', 'paused', 'inactive', 'gone'] as const;

export type ChatState = (typeof CHAT_STATES)[number];

/** The XEP-0085 chat state a message carries; undefined when it carries none, and an error when it carries more than one, which no assertion should read as either. */
export const chatStateOf = (stanza: Stanza): ChatState | undefined => {
	const states = stanza
		.getChildElements()
		.filter((child: Stanza) => child.getNS() === NS.chatStates && (CHAT_STATES as readonly string[]).includes(child.name))
		.map((child: Stanza) => child.name as ChatState);
	if (states.length > 1) {
		throw new Error(`A message carries more than one chat state: ${states.join(', ')}`);
	}
	return states[0];
};

/** A chat state alone, with no body, from `from`: a contact's bare JID, or a room occupant's full JID. */
export const isChatState =
	({ from, state }: { from: string; state?: ChatState }): Predicate =>
	(stanza) =>
		stanza.name === 'message' &&
		stanza.attrs.type !== 'error' &&
		matchesJid(stanza.attrs.from, from) &&
		stanza.getChild('body') === undefined &&
		chatStateOf(stanza) !== undefined &&
		(state === undefined || chatStateOf(stanza) === state);

/** The XEP-0115 entity capabilities a presence carries; undefined when it carries none. */
export const capsOf = (stanza: Stanza): { hash: string; node: string; ver: string } | undefined => {
	const caps = stanza.getChild('c', NS.caps);
	return caps && { hash: caps.attrs.hash, node: caps.attrs.node, ver: caps.attrs.ver };
};

/** The id of the message an XEP-0308 correction replaces; undefined for a plain message. */
export const replacedId = (stanza: Stanza): string | undefined => stanza.getChild('replace', NS.correction)?.attrs.id;

export const isGroupchat =
	({ roomJid, nick, body }: { roomJid: string; nick?: string; body?: string }): Predicate =>
	(stanza) =>
		stanza.name === 'message' &&
		stanza.attrs.type === 'groupchat' &&
		bare(stanza.attrs.from) === bare(roomJid) &&
		(nick === undefined || stanza.attrs.from?.split('/')[1] === nick) &&
		(body === undefined || stanza.getChildText('body') === body);

/** The room telling its occupants its subject (XEP-0045 §8.1). */
export const isRoomSubject =
	({ roomJid, subject }: { roomJid: string; subject: string }): Predicate =>
	(stanza) =>
		isGroupchat({ roomJid })(stanza) && stanza.getChildText('subject') === subject;

/** A mediated (XEP-0045) or direct (XEP-0249) invitation into the given room. */
export const isRoomInvite =
	(roomJid: string): Predicate =>
	(stanza) =>
		stanza.name === 'message' &&
		((bare(stanza.attrs.from) === bare(roomJid) && stanza.getChild('x', NS.mucUser)?.getChild('invite') !== undefined) ||
			bare(stanza.getChild('x', 'jabber:x:conference')?.attrs.jid) === bare(roomJid));
