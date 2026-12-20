import type { IMatrixRTCMembership, IUser, IVideoConference } from '@rocket.chat/core-typings';
import type { DeleteResult, Document, FindCursor, UpdateResult } from 'mongodb';

import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';
import type { IBaseModel } from './IBaseModel';

export interface IMatrixRTCMembershipsModel extends IBaseModel<IMatrixRTCMembership> {
	/** The memberships of one session that still count at `now`. */
	findActiveBySession(mrid: string, slotId: string, now?: Date): FindCursor<IMatrixRTCMembership>;

	/** The memberships attached to one conference that still count at `now`. */
	/** Any membership another server announced in a session that still counts. */
	findOneActiveRemoteBySession(mrid: string, slotId: string, now?: Date): Promise<Pick<IMatrixRTCMembership, '_id'> | null>;

	findActiveByCallId(callId: IVideoConference['_id'], now?: Date): FindCursor<IMatrixRTCMembership>;

	/** The membership this server announced for one of its users in a conference, if it still counts. */
	findOneActiveLocal(callId: IVideoConference['_id'], uid: IUser['_id'], now?: Date): Promise<IMatrixRTCMembership | null>;

	/** Memberships past their expiry that are still on record. */
	findExpired(now?: Date): FindCursor<IMatrixRTCMembership>;

	/** Forgets the given memberships, but only those still expired at `now`: one renewed meanwhile counts again. */
	removeExpiredByIds(ids: IMatrixRTCMembership['_id'][], now?: Date): Promise<DeleteResult>;

	/** Every membership this server announced for one of its users in a conference, whether or not it still counts. */
	findLocalByCallIdAndUid(callId: IVideoConference['_id'], uid: IUser['_id']): FindCursor<IMatrixRTCMembership>;

	/** Every membership this server announced for its users in a conference, whether or not it still counts. */
	findLocalByCallId(callId: IVideoConference['_id']): FindCursor<IMatrixRTCMembership>;

	/** Records that a membership was announced again, by a new event, and counts until `expiresAt`. */
	updateAnnouncementById(
		_id: IMatrixRTCMembership['_id'],
		announcement: Pick<IMatrixRTCMembership, 'eventId' | 'expiresAt'>,
	): Promise<UpdateResult>;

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

	/** Attaches every membership of a session that still counts to the conference mirroring it. */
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
