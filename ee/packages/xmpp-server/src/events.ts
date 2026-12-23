import type Element from 'ltx/lib/Element.js';

import type { ChatState } from './xml/chatStates.js';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'failed';

export type IncomingChatMessage = {
	/** Full JIDs, domain-normalized. */
	from: string;
	to: string;
	body: string;
	id?: string;
	thread?: string;
	/** The sender's id for the message this one corrects (XEP-0308). */
	replaceId?: string;
	chatState?: ChatState;
	raw: Element;
};

/** A `chat` or `normal` message without a body that carries exactly one chat state. */
export type IncomingChatState = {
	/** Full JIDs, domain-normalized. */
	from: string;
	to: string;
	chatState: ChatState;
	raw: Element;
};

export type IncomingPresence = {
	from: string;
	to: string;
	availability: 'available' | 'unavailable';
	show?: 'away' | 'chat' | 'dnd' | 'xa';
	status?: string;
	raw: Element;
};

/** Why an occupant is no longer in a hosted room: their own leave, a removal on the Rocket.Chat side, or a failed delivery. */
export type MucLeaveReason = 'left' | 'kicked' | 'banned' | 'unreachable' | 'displaced';

export type MucRemoteOccupant = {
	nick: string;
	/** Real JID when the room is non-anonymous. */
	jid?: string;
	role: string;
	affiliation: string;
};

export type XMPPServerEventMap = {
	'server.started': { port: number };
	'server.stopped': void;
	'connection.established': { domain: string; direction: 'inbound' | 'outbound'; tls: boolean; authMethod: 'dialback' | 'sasl-external' };
	'connection.lost': { domain: string; direction: 'inbound' | 'outbound'; error?: Error };
	'connection.failed': { domain: string; attempts: number; error: Error };
	'error': { scope: 'stream' | 'stanza' | 'dialback' | 'muc' | 'internal'; domain?: string; error: Error; raw?: Element };

	'message.received': IncomingChatMessage;
	'message.chatState': IncomingChatState;
	'message.error': { originalId?: string; from: string; to: string; condition: string; raw: Element };
	'presence.received': IncomingPresence;
	'presence.subscriptionRequest': { from: string; to: string };
	'presence.subscribed': { from: string; to: string };
	'presence.unsubscribed': { from: string; to: string };
	'presence.probe': { from: string; to: string; id?: string };
	/** `condition` is the RFC 6120 defined condition the error carries. */
	'presence.error': { from: string; to: string; condition: string; raw: Element };

	'muc.occupantJoined': { roomId: string; nick: string; jid: string; role: string };
	'muc.occupantLeft': { roomId: string; nick: string; jid: string; reason?: MucLeaveReason };
	'muc.messageReceived': {
		roomId: string;
		fromNick: string;
		fromJid: string;
		body: string;
		id?: string;
		replaceId?: string;
		chatState?: ChatState;
		raw: Element;
	};
	/** A `groupchat` without a body from a current occupant of a hosted room that carries exactly one chat state. */
	'muc.chatStateReceived': { roomId: string; fromNick: string; fromJid: string; chatState: ChatState; raw: Element };
	'muc.subjectChanged': { roomId: string; fromNick: string; subject: string };
	'muc.inviteReceived': { roomJid: string; toLocalJid: string; fromJid: string; reason?: string; password?: string };

	'muc.remoteJoined': { roomJid: string; localJid: string; nick: string; occupants: MucRemoteOccupant[] };
	'muc.remoteJoinFailed': { roomJid: string; localJid: string; condition: string };
	'muc.remoteOccupantJoined': { roomJid: string; occupant: MucRemoteOccupant };
	'muc.remoteOccupantLeft': { roomJid: string; nick: string };
	'muc.remoteMessage': {
		roomJid: string;
		fromNick: string;
		/** The sender's bare real JID, when the room disclosed it to any of our sessions; never one of our own domains. */
		fromJid?: string;
		body: string;
		/** The XEP-0359 stanza id the room stamped on the message (its `by` is the room), when it stamped one. */
		id?: string;
		/** The id the sender gave the message, which survives the room assigning its own. */
		originId?: string;
		/** The stanza's `id` attribute, which XEP-0308 corrections reference. */
		senderId?: string;
		/** The XEP-0421 id that tells apart occupants who held the same nick. */
		occupantId?: string;
		replaceId?: string;
		/** Never set on a message from any of our members' nicks, whose typing is shown locally already (chat-states R10). */
		chatState?: ChatState;
		raw: Element;
	};
	/** A `groupchat` without a body from a remote room that carries exactly one chat state, from a nick none of our members' sessions holds. */
	'muc.remoteChatState': {
		roomJid: string;
		fromNick: string;
		/** As on `muc.remoteMessage`. */
		fromJid?: string;
		chatState: ChatState;
		raw: Element;
	};
	'muc.remoteSessionLost': { roomJid: string; localJid: string };
};
