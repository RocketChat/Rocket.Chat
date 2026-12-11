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

/** A room moderator made a member a moderator from their XMPP client, which Rocket.Chat's `set-moderator` does not cover (fmn-spiral-6 managed-rooms R13) */
export interface IServerEventXmppRoomModeratorGranted extends IAuditServerEventType<
	{ key: 'room'; value: MinimalRoom } | { key: 'requester'; value: string } | { key: 'member'; value: string }
> {
	t: 'xmpp.room.moderator.granted';
}

/** A remote user asked the owners of a members-only room for membership (fmn-spiral-6 managed-rooms R12) */
export interface IServerEventXmppRoomMembershipRequested extends IAuditServerEventType<
	{ key: 'room'; value: MinimalRoom } | { key: 'requester'; value: string } | { key: 'nick'; value: string }
> {
	t: 'xmpp.room.membership.requested';
}

/** An owner approved a membership request, which made the requester a member (R12) */
export interface IServerEventXmppRoomMembershipApproved extends IAuditServerEventType<
	{ key: 'room'; value: MinimalRoom } | { key: 'requester'; value: string } | { key: 'owner'; value: string }
> {
	t: 'xmpp.room.membership.approved';
}

/** An owner denied a membership request (R12) */
export interface IServerEventXmppRoomMembershipDenied extends IAuditServerEventType<
	{ key: 'room'; value: MinimalRoom } | { key: 'requester'; value: string } | { key: 'owner'; value: string }
> {
	t: 'xmpp.room.membership.denied';
}

/** A temporary room was deleted when its last member left (fmn-spiral-6 managed-rooms R15) */
export interface IServerEventXmppRoomTemporaryDeleted extends IAuditServerEventType<{ key: 'room'; value: MinimalRoom }> {
	t: 'xmpp.room.temporary.deleted';
}

/** The federation security events (fmn-spiral-6 accounting R1) */
export type XmppAuditServerEventKey = Extract<keyof IServerEvents, `xmpp.${string}`>;
