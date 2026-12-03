import type {
	IGroupVideoConference,
	ILivechatVideoConference,
	IRoom,
	IUser,
	IVideoConferenceProviderParticipant,
	VideoConference,
	VideoConferenceLeaveReason,
	VideoConferenceStatus,
	IVoIPVideoConference,
} from '@rocket.chat/core-typings';
import type { AggregationCursor, FindCursor, UpdateOptions, UpdateFilter, UpdateResult, FindOptions, WithId } from 'mongodb';

import type { FindPaginated, IBaseModel, InsertionModel } from './IBaseModel';

export interface IVideoConferenceModel extends IBaseModel<VideoConference> {
	findPaginatedByRoomId(
		rid: IRoom['_id'],
		{ offset, count }: { offset?: number; count?: number },
	): FindPaginated<AggregationCursor<VideoConference>>;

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
	}: Required<Pick<IGroupVideoConference, 'rid' | 'title' | 'createdBy' | 'providerName'>> &
		Pick<
			IGroupVideoConference,
			'mediaCallIds' | 'sipAlias' | 'discussionRid' | 'scheduledConferenceId' | 'callType' | 'hosts' | 'providerData'
		>): Promise<string>;

	createLivechat({
		providerName,
		...callDetails
	}: Required<Pick<ILivechatVideoConference, 'rid' | 'createdBy' | 'providerName'>>): Promise<string>;

	updateOneById(
		_id: string,
		update: UpdateFilter<VideoConference> | Partial<VideoConference>,
		options?: UpdateOptions,
	): Promise<UpdateResult>;

	setDataById(callId: string, data: Partial<Omit<VideoConference, '_id' | 'sipAlias'>>): Promise<void>;

	setEndedById(callId: string, endedBy?: { _id: string; name: string; username: string }, endedAt?: Date): Promise<void>;

	setRingingById(callId: string, ringing: boolean): Promise<void>;

	setStatusById(callId: string, status: VideoConference['status']): Promise<void>;

	setUrlById(callId: string, url: string): Promise<void>;

	/** Names a group conference. Only that kind carries a title of its own. */
	setTitleById(callId: string, title: string): Promise<void>;

	setProviderDataById(callId: string, providerData: Record<string, any> | undefined): Promise<void>;

	/** Associates a user with the call. It never marks them present — `setUserJoinedById` is what arriving does. */
	addMemberById(callId: string, user: Required<Pick<IUser, '_id' | 'name' | 'username' | 'avatarETag'>> & { ts?: Date }): Promise<void>;

	setUserJoinedById(callId: string, uid: IUser['_id'], joinedAt?: Date): Promise<void>;

	setUserDeclinedById(callId: string, uid: IUser['_id'], declinedAt?: Date): Promise<void>;
	addUserProviderParticipantById(callId: string, uid: IUser['_id'], participant: IVideoConferenceProviderParticipant): Promise<void>;
	setUserProviderParticipantLeftById(callId: string, uid: IUser['_id'], participantId: string, leftAt: Date): Promise<void>;
	setUserProviderParticipantWaitingById(callId: string, uid: IUser['_id'], participantId: string, waiting: boolean): Promise<boolean>;
	addExternalParticipantById(callId: string, participant: IVideoConferenceProviderParticipant): Promise<boolean>;
	setExternalParticipantLeftById(callId: string, participantId: string, leftAt: Date): Promise<boolean>;
	setExternalParticipantWaitingById(callId: string, participantId: string, waiting: boolean): Promise<boolean>;
	setUserJoinedIfConnectedById(callId: string, uid: IUser['_id'], joinedAt: Date): Promise<boolean>;
	setUserLeftIfDisconnectedById(callId: string, uid: IUser['_id'], leftAt: Date, connectedAt: Date): Promise<boolean>;
	unsetUserRingingById(callId: string, uid: IUser['_id']): Promise<void>;
	setUserLeftById(callId: string, uid: IUser['_id'], leftAt?: Date, reason?: VideoConferenceLeaveReason): Promise<void>;
	setUsersRingingById(callId: string, uids: IUser['_id'][], ringingAt?: Date): Promise<void>;

	/**
	 * Renews one member's presence lease, and with it any departure that was inferred rather than reported.
	 * Answers atomically with what the write found: `null` when nothing matched (ended call, unknown member,
	 * reported leave), otherwise whether an inferred departure was revived, with the call's room and provider.
	 */
	renewUserPresenceById(
		callId: string,
		uid: IUser['_id'],
		lastSeenAt?: Date,
		inferredReasons?: VideoConferenceLeaveReason[],
	): Promise<{ revived: boolean; rid: IRoom['_id']; providerName: string } | null>;

	/** Every open call, with the roster and provider the presence sweep judges it by. */
	findActiveWithMembers(): FindCursor<Pick<VideoConference, '_id' | 'rid' | 'users' | 'providerName'>>;

	setMessageById(callId: string, messageType: keyof VideoConference['messages'], messageId: string): Promise<void>;

	updateUserReferences(userId: IUser['_id'], username: IUser['username'], name: IUser['name']): Promise<void>;

	increaseAnonymousCount(callId: IGroupVideoConference['_id']): Promise<void>;

	unsetDiscussionRidById(callId: string): Promise<void>;

	setDiscussionRidById(callId: string, discussionRid: IRoom['_id']): Promise<void>;

	unsetDiscussionRid(discussionRid: IRoom['_id']): Promise<void>;

	createVoIP(call: InsertionModel<IVoIPVideoConference>): Promise<string | undefined>;

	findOneByMediaCallId<T extends VideoConference>(callId: string, options?: FindOptions<T>): Promise<T | null>;

	setSipAliasById(callId: string, sipAlias: string): Promise<void>;

	unsetSipAliasById(callId: string): Promise<void>;

	addMediaCallIdByProviderNameAndSipAlias(
		providerName: string,
		sipAlias: string,
		mediaCallId: string,
	): Promise<WithId<VideoConference> | null>;

	findOneByProviderNameAndSipAlias<T extends VideoConference>(
		providerName: string,
		sipAlias: string,
		options?: FindOptions<T>,
	): Promise<T | null>;

	/** The conference started from a booking that is still running, if any; a booking has at most one at a time. */
	findOneLiveByScheduledConferenceId<T extends VideoConference>(scheduledConferenceId: string, options?: FindOptions<T>): Promise<T | null>;

	addMediaCallIdByConferenceId(conferenceId: string, mediaCallId: string): Promise<UpdateResult>;

	increaseSipParticipantCount(sipAlias: string): Promise<VideoConference | null>;

	increaseWebRTCParticipantCount(conferenceId: string): Promise<VideoConference | null>;
}
