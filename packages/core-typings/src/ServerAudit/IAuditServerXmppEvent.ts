import type { IAuditServerEventType, IServerEvents } from '..';
import type { MinimalRoom } from './IAuditServerAbacAction';

export type XmppLinkDirection = 'inbound' | 'outbound';

/** Why a peer server was refused for its certificate */
export type XmppPeerRejectionReason = 'no-tls' | 'no-certificate' | 'untrusted-certificate' | 'name-mismatch';

/** Why a remote user was not let into a room hosted here */
export type XmppRoomJoinRefusal = 'no-room' | 'local-jid' | 'banned' | 'not-cleared' | 'members-only' | 'wrong-password';

export interface IServerEventXmppLinkEstablished extends IAuditServerEventType<
	| { key: 'domain'; value: string }
	| { key: 'direction'; value: XmppLinkDirection }
	| { key: 'authMethod'; value: 'dialback' | 'sasl-external' }
	| { key: 'tls'; value: boolean }
> {
	t: 'xmpp.link.established';
}

export interface IServerEventXmppLinkClosed extends IAuditServerEventType<
	| { key: 'domain'; value: string }
	| { key: 'direction'; value: XmppLinkDirection }
	| { key: 'outcome'; value: 'lost' | 'failed' }
	| { key: 'error'; value: string | undefined }
> {
	t: 'xmpp.link.closed';
}

export interface IServerEventXmppPeerRejected extends IAuditServerEventType<
	| { key: 'domain'; value: string }
	| { key: 'direction'; value: XmppLinkDirection }
	| { key: 'reason'; value: XmppPeerRejectionReason }
	| { key: 'detail'; value: string | undefined }
> {
	t: 'xmpp.peer.rejected';
}

export interface IServerEventXmppRoomJoinRefused extends IAuditServerEventType<
	| { key: 'room'; value: MinimalRoom | null }
	| { key: 'occupant'; value: string }
	| { key: 'refusal'; value: XmppRoomJoinRefusal }
> {
	t: 'xmpp.room.join.refused';
}

/** The federation security events (fmn-spiral-6 accounting R1) */
export type XmppAuditServerEventKey = Extract<keyof IServerEvents, `xmpp.${string}`>;
