import type {
	IGroupVideoConference,
	ILivechatVideoConference,
	IRoom,
	IUser,
	VideoConference,
	VideoConferenceLeaveReason,
	VideoConferenceMemberFederation,
	VideoConferenceStatus,
	IVoIPVideoConference,
} from '@rocket.chat/core-typings';
import type { FindCursor, UpdateOptions, UpdateFilter, UpdateResult, FindOptions, Document } from 'mongodb';

import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection.js';
import type { FindPaginated, IBaseModel, InsertionModel } from './IBaseModel.js';

export interface IVideoConferenceModel extends IBaseModel<VideoConference> {
	findPaginatedByRoomId(
		rid: IRoom['_id'],
		{ offset, count }: { offset?: number; count?: number },
	): FindPaginated<FindCursor<VideoConference>>;

	findAllLongRunning(minDate: Date): Promise<FindCursor<Pick<VideoConference, '_id'>>>;

	countByTypeAndStatus(
		type: VideoConference['type'],
		status: VideoConferenceStatus,
		options: FindOptions<VideoConference>,
	): Promise<number>;

	createDirect({ providerName, ...callDetails }: Pick<VideoConference, 'rid' | 'createdBy' | 'providerName'>): Promise<string>;

	createGroup({
		providerName,
		...callDetails
	}: Required<Pick<IGroupVideoConference, 'rid' | 'title' | 'createdBy' | 'providerName'>>): Promise<string>;

	createLivechat({
		providerName,
		...callDetails
	}: Required<Pick<ILivechatVideoConference, 'rid' | 'createdBy' | 'providerName'>>): Promise<string>;

	updateOneById(
		_id: string,
		update: UpdateFilter<VideoConference> | Partial<VideoConference>,
		options?: UpdateOptions,
	): Promise<UpdateResult>;

	setDataById(callId: string, data: Partial<Omit<VideoConference, '_id'>>): Promise<void>;

	setEndedById(callId: string, endedBy?: { _id: string; name: string; username: string }, endedAt?: Date): Promise<void>;

	setRingingById(callId: string, ringing: boolean): Promise<void>;

	setStatusById(callId: string, status: VideoConference['status']): Promise<void>;

	setUrlById(callId: string, url: string): Promise<void>;

	/** Names a group conference. Only that kind carries a title of its own. */
	setTitleById(callId: string, title: string): Promise<void>;

	setProviderDataById(callId: string, providerData: Record<string, any> | undefined): Promise<void>;

	/** Associates a user with the call. It never marks them present — `setUserJoinedById` is what arriving does. */
	addMemberById(callId: string, user: Required<Pick<IUser, '_id' | 'name' | 'username' | 'avatarETag'>> & { ts?: Date }): Promise<void>;

	/** Marks a member present; a member of another server arrives with where they publish. */
	setUserJoinedById(callId: string, uid: IUser['_id'], joinedAt?: Date, federation?: VideoConferenceMemberFederation): Promise<void>;

	/** `setUserJoinedById`, only while the call has not ended; whether it had not. */
	setUserJoinedInOngoingCallById(
		callId: string,
		uid: IUser['_id'],
		joinedAt?: Date,
		federation?: VideoConferenceMemberFederation,
	): Promise<boolean>;

	/**
	 * Ends the call only if nobody is in it, and, given `leftBefore`, nobody left it after then; whether it ended. Read
	 * and write are one, so a member arriving meanwhile keeps the call going.
	 */
	setEndedIfEmptyById(callId: string, endedAt?: Date, leftBefore?: Date): Promise<boolean>;

	setUserDeclinedById(callId: string, uid: IUser['_id'], declinedAt?: Date): Promise<void>;
	setUserLeftById(callId: string, uid: IUser['_id'], leftAt?: Date, reason?: VideoConferenceLeaveReason): Promise<void>;
	setUsersRingingById(callId: string, uids: IUser['_id'][], ringingAt?: Date): Promise<void>;

	/** Records where a member of a federated conference publishes; an identical entry modifies nothing. */
	setMemberFederationById(callId: string, uid: IUser['_id'], federation: VideoConferenceMemberFederation): Promise<UpdateResult>;

	/**
	 * Renews one member's presence lease, and with it any departure that was inferred rather than reported.
	 * Answers atomically with what the write found: `null` when nothing matched (ended call, unknown member,
	 * reported leave), otherwise whether an inferred departure was revived, whether the member had joined at all
	 * (someone still being rung has not), and the call's room and provider.
	 */
	renewUserPresenceById(
		callId: string,
		uid: IUser['_id'],
		lastSeenAt?: Date,
		inferredReasons?: VideoConferenceLeaveReason[],
	): Promise<{ revived: boolean; joined: boolean; rid: IRoom['_id']; providerName: string } | null>;

	/** Every open call, with the roster and provider the presence sweep judges it by. */
	findActiveWithMembers(): FindCursor<Pick<VideoConference, '_id' | 'rid' | 'users' | 'providerName'>>;

	setMessageById(callId: string, messageType: keyof VideoConference['messages'], messageId: string): Promise<void>;

	updateUserReferences(userId: IUser['_id'], username: IUser['username'], name: IUser['name']): Promise<void>;

	increaseAnonymousCount(callId: IGroupVideoConference['_id']): Promise<void>;

	unsetDiscussionRidById(callId: string): Promise<void>;

	setDiscussionRidById(callId: string, discussionRid: IRoom['_id']): Promise<void>;

	unsetDiscussionRid(discussionRid: IRoom['_id']): Promise<void>;

	createVoIP(call: InsertionModel<IVoIPVideoConference>): Promise<string | undefined>;

	/** Every open conference that mirrors the call of a federated room. */
	findActiveFederated<T extends Document = VideoConference, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;

	/**
	 * Gives the status of an ended conference to those of a federated session whose ending recorded none, which would
	 * otherwise keep holding the session. Whether there was any.
	 */
	setEndedStatusOfEndedByFederationSession(mrid: string, slotId: string): Promise<boolean>;

	/** An open conference mirroring one MatrixRTC session of a federated room. */
	findOneActiveByFederationSession<
		T extends Document = VideoConference,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		mrid: string,
		slotId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null>;
}
