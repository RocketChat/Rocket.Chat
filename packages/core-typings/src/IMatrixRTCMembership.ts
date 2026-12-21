import type { IRocketChatRecord } from './IRocketChatRecord';
import type { IRoom } from './IRoom';
import type { IUser } from './IUser';
import type { IVideoConference, VideoConferenceMemberFederation } from './IVideoConference';

/**
 * How a MatrixRTC membership is expressed in the room: Matrix 2.0 sticky events, or the state events Element Call
 * still sends by default.
 */
export type MatrixRTCMode = 'matrix_2_0' | 'compatibility';

/** Where a member publishes their media, as their membership announces it. */
export type MatrixRTCLiveKitTransport = {
	type: 'livekit';
	/** The service that issues tokens for the member's SFU. */
	serviceUrl: string;
};

/**
 * One device's presence in one MatrixRTC session, announced by this server for one of its users or received from
 * another server. A user is in a federated call while any of their memberships is.
 */
export interface IMatrixRTCMembership extends IRocketChatRecord {
	rid: IRoom['_id'];
	/** The Matrix room the session lives in. */
	mrid: string;
	slotId: string;
	/** The conference mirroring the session here, once there is one. */
	callId?: IVideoConference['_id'];
	mode: MatrixRTCMode;
	/** The member's Matrix user id. */
	userId: string;
	/** The member's user here: a local user, or the federated user standing for a remote one. */
	uid: IUser['_id'];
	/** Announced by this server, on behalf of one of its own users. */
	local: boolean;
	deviceId: string;
	/** Fresh for every join, so a rejoin is a different membership. */
	memberId: string;
	/** The key of the compatibility state event, which the leave has to reuse. */
	stateKey?: string;
	/** The event that last announced or refreshed the membership: what a ring relates to. */
	eventId?: string;
	transport: MatrixRTCLiveKitTransport;
	/** The homeserver that owns the member's SFU: always the member's own. */
	serverName: string;
	/** The LiveKit identity the member publishes as, which is how their media is told apart. */
	livekitIdentity: string;
	/**
	 * Other identities a remote member may publish as. Matrix clients of different generations derive the identity
	 * differently from the same membership, so a participant matching any of them is this member.
	 */
	livekitIdentityAliases?: string[];
	callIntent?: 'audio' | 'video';
	/** The latest ring the member sent, the Matrix users it rang, and when it was recorded: what a decline relates to. */
	notification?: { eventId: string; userIds: string[]; rungAt?: Date };
	/** The member's raised hand: the reaction that raised it, which lowering it redacts. */
	hand?: { eventId: string; raisedAt: Date };
	joinedAt: Date;
	/** Past this, the membership no longer counts, whether or not a leave ever arrives. */
	expiresAt: Date;
	/**
	 * Claimed by a join of this server's that has yet to announce it: it does not count, and `expiresAt` is when the
	 * claim lapses, presumed abandoned.
	 */
	pending?: true;
	/** Some instance is announcing the membership again; others leave it to that one until then. */
	refreshingUntil?: Date;
	/**
	 * Some instance is announcing that the member left: the membership still counts, and is never announced again, until
	 * that leave is out or, presumed abandoned, until then.
	 */
	leavingUntil?: Date;
}

/** What a join of this server's claims for its user before announcing them, so that only one join announces them. */
export type MatrixRTCMembershipClaim = Omit<
	IMatrixRTCMembership,
	'_id' | '_updatedAt' | 'eventId' | 'hand' | 'notification' | 'pending' | 'refreshingUntil' | 'leavingUntil'
> & { local: true; pending: true };

/** The key that tells one SFU of a federated call from another: its token service's address. */
export const getMatrixRTCTransportKey = (transport: MatrixRTCLiveKitTransport): string => transport.serviceUrl;

/** Where a member publishes, as a conference's roster tells clients: from the member's latest membership. */
export const getVideoConferenceMemberFederation = ({
	serverName,
	transport,
	livekitIdentity,
	livekitIdentityAliases,
	local,
	hand,
}: Pick<
	IMatrixRTCMembership,
	'serverName' | 'transport' | 'livekitIdentity' | 'livekitIdentityAliases' | 'local' | 'hand'
>): VideoConferenceMemberFederation => ({
	serverName,
	transport: getMatrixRTCTransportKey(transport),
	livekitIdentity,
	...(livekitIdentityAliases && { livekitIdentityAliases }),
	local,
	...(!local && hand && { handRaisedAt: hand.raisedAt }),
});
