import type Element from 'ltx/lib/Element';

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
	/** The id of the message this one retracts (XEP-0424): the sender's id in a direct message. */
	retractId?: string;
	/** The XEP-0258 label the message carries, unread (ADR SL-0001). */
	securityLabel?: Element;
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
	/** A peer was refused because its certificate does not prove its domain (fmn-spiral-6 transport-security R4). */
	'tls.peerRejected': {
		domain: string;
		direction: 'inbound' | 'outbound';
		reason: 'no-certificate' | 'untrusted-certificate' | 'name-mismatch' | 'no-tls';
		/** The TLS library's reason the certificate is untrusted, e.g. `CERT_REVOKED`, or OCSP's: `CERT_REVOKED` or `REVOCATION_UNKNOWN` (R10). */
		detail?: string;
	};
	'error': { scope: 'stream' | 'stanza' | 'dialback' | 'muc' | 'internal'; domain?: string; error: Error; raw?: Element };

	'message.received': IncomingChatMessage;
	'message.error': { originalId?: string; from: string; to: string; condition: string; raw: Element };
	'presence.received': IncomingPresence;
	'presence.subscriptionRequest': { from: string; to: string };
	'presence.subscribed': { from: string; to: string };
	'presence.unsubscribed': { from: string; to: string };
	'presence.probe': { from: string; to: string };

	'muc.occupantJoined': { roomId: string; nick: string; jid: string; role: string };
	'muc.occupantLeft': { roomId: string; nick: string; jid: string; reason?: 'left' | 'kicked' };
	'muc.messageReceived': {
		roomId: string;
		fromNick: string;
		fromJid: string;
		body: string;
		id?: string;
		replaceId?: string;
		/** The archive id the room gave the message this one retracts (XEP-0424) */
		retractId?: string;
		securityLabel?: Element;
		raw: Element;
	};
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
		/** The id of the message this one retracts (XEP-0424): the room's stanza id, or the sender's id when it stamps none. */
		retractId?: string;
		securityLabel?: Element;
		raw: Element;
	};
	/** The room stamped its archive id on a message a local user sent it (XEP-0359), which a later retraction names */
	'muc.remoteOwnMessageArchived': { roomJid: string; localJid: string; id: string; stanzaId: string };
	'muc.remoteSessionLost': { roomJid: string; localJid: string };
};
