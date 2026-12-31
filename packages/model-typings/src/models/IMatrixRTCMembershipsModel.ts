import type { IMatrixRTCMembership, IUser, IVideoConference, MatrixRTCMembershipClaim } from '@rocket.chat/core-typings';
import type { DeleteResult, Document, FindCursor, UpdateResult } from 'mongodb';

import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';
import type { IBaseModel } from './IBaseModel';

export interface IMatrixRTCMembershipsModel extends IBaseModel<IMatrixRTCMembership> {
	/** The memberships of one session that still count at `now`. */
	findActiveBySession(mrid: string, slotId: string, now?: Date): FindCursor<IMatrixRTCMembership>;

	/** Any membership another server announced in a session that still counts. */
	findOneActiveRemoteBySession(mrid: string, slotId: string, now?: Date): Promise<Pick<IMatrixRTCMembership, '_id'> | null>;

	/** The memberships attached to one conference that still count at `now`. */
	findActiveByCallId(callId: IVideoConference['_id'], now?: Date): FindCursor<IMatrixRTCMembership>;

	/**
	 * The membership this server announced for one of its users in a conference, if it still counts: one whose leave is
	 * being announced does, until the leave is out.
	 */
	findOneActiveLocal(callId: IVideoConference['_id'], uid: IUser['_id'], now?: Date): Promise<IMatrixRTCMembership | null>;

	/**
	 * Claims, for one of this server's users in a conference, the membership a join is about to announce, taking the
	 * place of one that expired, a claim that lapsed or a leave that was abandoned. Fails with a duplicate key while
	 * another one stands.
	 */
	claimLocal(claim: MatrixRTCMembershipClaim, now?: Date): Promise<IMatrixRTCMembership | null>;

	/** Records that a claimed membership was announced, unless the claim is no longer this device's. */
	setAnnouncedById(
		_id: IMatrixRTCMembership['_id'],
		deviceId: IMatrixRTCMembership['deviceId'],
		announcement: Required<Pick<IMatrixRTCMembership, 'eventId' | 'joinedAt' | 'expiresAt'>>,
	): Promise<boolean>;

	/** Forgets a membership of one device, telling whether this call is the one that did. */
	removeByIdAndDeviceId(_id: IMatrixRTCMembership['_id'], deviceId: IMatrixRTCMembership['deviceId']): Promise<boolean>;

	/** Withdraws a claim of one device that is still waiting to be announced, telling whether this call is the one that did. */
	removeClaimById(_id: IMatrixRTCMembership['_id'], deviceId: IMatrixRTCMembership['deviceId']): Promise<boolean>;

	/**
	 * Takes the turn to announce that an announced membership left, until `until`, unless another leave holds it and it
	 * has not lapsed. From then on the membership is never announced again.
	 */
	markLeavingById(_id: IMatrixRTCMembership['_id'], deviceId: IMatrixRTCMembership['deviceId'], until: Date, now?: Date): Promise<boolean>;

	/**
	 * Takes the turn to announce a membership again, as of the announcement read, unless another instance holds the
	 * turn and it has not lapsed, or the member is leaving.
	 */
	claimRefreshById(_id: IMatrixRTCMembership['_id'], eventId: string, until: Date, now?: Date): Promise<boolean>;

	/** Memberships past their expiry that are still on record. */
	findExpired(now?: Date): FindCursor<IMatrixRTCMembership>;

	/** Forgets the given memberships, but only those still expired at `now`: one renewed meanwhile counts again. */
	removeExpiredByIds(ids: IMatrixRTCMembership['_id'][], now?: Date): Promise<DeleteResult>;

	/**
	 * Every membership this server announced, or claimed to announce, for one of its users in a conference, whether or
	 * not it still counts.
	 */
	findLocalByCallIdAndUid(callId: IVideoConference['_id'], uid: IUser['_id']): FindCursor<IMatrixRTCMembership>;

	/** Every membership this server announced, or claimed to announce, for its users in a conference. */
	findLocalByCallId(callId: IVideoConference['_id']): FindCursor<IMatrixRTCMembership>;

	/**
	 * Records that a membership was announced again, by a new event, and counts until `expiresAt`, giving up the turn
	 * to announce it. Whether the membership of that device is still on record, and not leaving.
	 */
	updateAnnouncementById(
		_id: IMatrixRTCMembership['_id'],
		deviceId: IMatrixRTCMembership['deviceId'],
		announcement: Required<Pick<IMatrixRTCMembership, 'eventId' | 'expiresAt'>>,
	): Promise<boolean>;

	/** The memberships other servers announced in one Matrix room, whether or not they still count. */
	findRemoteByRoom(mrid: string): FindCursor<IMatrixRTCMembership>;

	/** The Matrix rooms in which other servers announced memberships this server still holds. */
	findRemoteRoomIds(): Promise<string[]>;

	/**
	 * Records a membership another server announced, keyed as its announcement is: by state key for a compatibility
	 * membership, by member id for a sticky one. When it was first seen is kept across refreshes; a new compatibility
	 * join under the same state key replaces it, and forgets the earlier join's hand and ring.
	 */
	upsertRemote(membership: Omit<IMatrixRTCMembership, '_id' | '_updatedAt' | 'callId' | 'local'>): Promise<UpdateResult>;

	/** Attaches every membership other servers announced in a session that still counts to the conference mirroring it. */
	attachSessionToCall(mrid: string, slotId: string, callId: IVideoConference['_id'], now?: Date): Promise<UpdateResult | Document>;

	/** A membership another server announced for one of its users in a Matrix room, whether or not it still counts. */
	findOneRemoteByUserId<T extends Document = IMatrixRTCMembership, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		mrid: string,
		userId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null>;

	/** The latest-joined membership another server announced for one of its users in a Matrix room that still counts. */
	findOneLatestLiveRemoteByUserId(mrid: string, userId: string, now?: Date): Promise<IMatrixRTCMembership | null>;

	setNotificationById(
		_id: IMatrixRTCMembership['_id'],
		notification: NonNullable<IMatrixRTCMembership['notification']>,
	): Promise<UpdateResult>;

	/** The membership whose member sent a ring, by the ring's event. */
	findOneByNotificationEventId(eventId: string): Promise<IMatrixRTCMembership | null>;

	/** Records the reaction that raised a member's hand, or forgets it once the hand is down. */
	setHandById(_id: IMatrixRTCMembership['_id'], hand: IMatrixRTCMembership['hand'] | null): Promise<UpdateResult>;

	/** Records a raised hand only if none is and the membership is still announced by that event. Whether it did. */
	raiseHandById(
		_id: IMatrixRTCMembership['_id'],
		membershipEventId: string,
		hand: NonNullable<IMatrixRTCMembership['hand']>,
	): Promise<boolean>;

	/** Replaces the reaction a raised hand is kept by, only if it is still the one given. Whether it did. */
	moveHandById(
		_id: IMatrixRTCMembership['_id'],
		fromHandEventId: string,
		hand: NonNullable<IMatrixRTCMembership['hand']>,
	): Promise<boolean>;

	/** Forgets a raised hand, only if it is still the one that reaction raised. Whether it did. */
	lowerHandById(_id: IMatrixRTCMembership['_id'], handEventId: string): Promise<boolean>;

	/** The membership of another server's member whose hand a reaction raised, by that reaction's event. */
	findOneRemoteByHandEventId(mrid: string, eventId: string): Promise<IMatrixRTCMembership | null>;

	/** The membership of another server's member whose latest ring in a conference rang a Matrix user. */
	findOneRemoteRinging(callId: IVideoConference['_id'], userId: string): Promise<IMatrixRTCMembership | null>;

	/** The membership another server announced for one of its users in a Matrix room by a given event. */
	findOneRemoteByEventIdAndUserId<
		T extends Document = IMatrixRTCMembership,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		mrid: string,
		eventId: string,
		userId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null>;
}
