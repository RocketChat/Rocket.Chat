import type {
	AtLeast,
	ConferenceScheduleRequest,
	ConferenceSchedulingOptions,
	ConferenceSchedulingParticipant,
	ExternalVideoConference,
	IGroupVideoConference,
	IRegisterUser,
	IRoom,
	IScheduledConference,
	IStats,
	IUser,
	IVideoConferenceProviderParticipant,
	IVoIPVideoConference,
	VideoConference,
	JoinableVideoConference,
	VideoConferenceCapabilities,
	VideoConferenceChatAccess,
	VideoConferenceChatAccessMode,
	VideoConferenceCreateData,
	VideoConferenceInstructions,
	ScheduledConferenceInvitation,
} from '@rocket.chat/core-typings';
import type { InsertionModel } from '@rocket.chat/model-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import type * as UiKit from '@rocket.chat/ui-kit';

export type VideoConferenceJoinOptions = {
	mic?: boolean;
	cam?: boolean;
};

export interface IVideoConfService {
	create(data: VideoConferenceCreateData, useAppUser?: boolean): Promise<VideoConferenceInstructions>;
	start(caller: IUser['_id'], rid: string, options: { title?: string; allowRinging?: boolean }): Promise<VideoConferenceInstructions>;
	join(uid: IUser['_id'] | undefined, callId: VideoConference['_id'], options: VideoConferenceJoinOptions): Promise<string>;
	getInfo(callId: VideoConference['_id'], uid: IUser['_id'] | undefined): Promise<UiKit.ModalSurfaceLayout>;
	cancel(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	get(callId: VideoConference['_id']): Promise<Omit<VideoConference, 'providerData'> | null>;
	getUnfiltered(callId: VideoConference['_id']): Promise<VideoConference | null>;
	list(roomId: IRoom['_id'], pagination?: { offset?: number; count?: number }): Promise<PaginatedResult<{ data: VideoConference[] }>>;
	setProviderData(callId: VideoConference['_id'], data: VideoConference['providerData'] | undefined): Promise<void>;
	setEndedBy(callId: VideoConference['_id'], endedBy: IUser['_id']): Promise<void>;
	setEndedAt(callId: VideoConference['_id'], endedAt: Date): Promise<void>;
	setStatus(callId: VideoConference['_id'], status: VideoConference['status']): Promise<void>;
	addUser(callId: VideoConference['_id'], userId?: IUser['_id'], ts?: Date): Promise<void>;
	listProviders(): Promise<{ key: string; label: string }[]>;
	listCapabilities(): Promise<{ providerName: string; capabilities: VideoConferenceCapabilities }>;
	listProviderCapabilities(providerName: string): Promise<VideoConferenceCapabilities>;
	declineLivechatCall(callId: VideoConference['_id']): Promise<boolean>;
	diagnoseProvider(uid: string, rid: string, providerName?: string): Promise<string | undefined>;
	getStatistics(): Promise<IStats['videoConf']>;
	validateAction(
		event: string,
		caller: IUser['_id'],
		params: { callId: VideoConference['_id']; uid: IUser['_id']; rid: IRoom['_id'] },
	): Promise<boolean>;
	assignDiscussionToConference(callId: VideoConference['_id'], rid: IRoom['_id'] | undefined): Promise<void>;
	addMembers(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
		usernames: NonNullable<IUser['username']>[],
		options?: { ring?: boolean; dialOut?: boolean },
	): Promise<{ added: IUser['_id'][]; dial: { username: NonNullable<IUser['username']>; number: string }[] }>;
	declineCall(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	leaveCall(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	recordProviderParticipant(
		callId: VideoConference['_id'],
		uid: IUser['_id'],
		participant: IVideoConferenceProviderParticipant,
	): Promise<void>;
	setProviderParticipantWaiting(callId: VideoConference['_id'], uid: IUser['_id'], participantId: string, waiting: boolean): Promise<void>;
	recordExternalParticipant(callId: VideoConference['_id'], participant: IVideoConferenceProviderParticipant): Promise<void>;
	setExternalParticipantWaiting(callId: VideoConference['_id'], participantId: string, waiting: boolean): Promise<void>;
	renewPresence(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	expirePresenceLeases(now?: Date): Promise<void>;
	ringMember(uid: IUser['_id'], callId: VideoConference['_id'], memberId: IUser['_id']): Promise<boolean>;
	listJoinableCalls(uid: IUser['_id']): Promise<JoinableVideoConference[]>;
	getChatAccess(uid: IUser['_id'], callId: VideoConference['_id']): Promise<VideoConferenceChatAccess>;
	/** `users` names people to bring in outright; left out, the members who cannot read the chat are worked out. */
	shareChatWithMembers(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
		mode: VideoConferenceChatAccessMode,
		users?: NonNullable<IUser['username']>[],
	): Promise<IRoom['_id']>;

	renameCall(uid: IUser['_id'], callId: VideoConference['_id'], title: string): Promise<void>;
	createVoIP(data: InsertionModel<IVoIPVideoConference>): Promise<IVoIPVideoConference['_id'] | undefined>;
	/** The room a conference created without anybody picking one should hang off, or `null` if none is set. */
	getRidForExternalConference(): Promise<IRoom['_id'] | null>;
	makePersistentChatUrlForConference(conferenceId: VideoConference['_id']): Promise<string>;
	/** The conference a dialled SIP alias stands for, creating it if this is the first person to ask. */
	initializeOrJoinScheduledConference(sipAlias: string, uid: IUser['_id']): Promise<VideoConference['_id']>;
	/** What the owner of an email address may book; nothing at all when the address belongs to no active user. */
	getSchedulingOptions(email: string): Promise<ConferenceSchedulingOptions>;
	/**
	 * The invitees whose addresses belong to active users other than the requester; nothing at all when the
	 * requester may not book.
	 */
	getSchedulingParticipants(email: string, invitees: string[]): Promise<ConferenceSchedulingParticipant[]>;
	/**
	 * Books a conference for the owner of an email address, to be started when somebody first reaches it.
	 *
	 * Throws `error-invalid-user` when the address belongs to no active user, `error-invalid-profile` when no
	 * profile has the id asked for, and `error-not-allowed` when they may not book that profile.
	 */
	scheduleConference(email: string, request: ConferenceScheduleRequest): Promise<ScheduledConferenceInvitation>;
	/** The conference running for a booking, starting one if none is — again after the previous one ended. */
	initializeOrJoinScheduledConferenceById(
		scheduledConferenceId: IScheduledConference['_id'],
		uid: IUser['_id'],
	): Promise<VideoConference['_id']>;
	/**
	 * The conference running for a booked alias, starting one on the requester's behalf if none is; `null` when
	 * no booking holds the alias.
	 */
	initializeScheduledConferenceBySipAlias(sipAlias: string): Promise<VideoConference['_id'] | null>;
	joinCall(
		call: ExternalVideoConference,
		user: AtLeast<IUser, '_id' | 'username' | 'name' | 'avatarETag'> | undefined,
		options: VideoConferenceJoinOptions,
	): Promise<string>;
	createEscalatedConference(
		data: Required<Pick<IGroupVideoConference, 'rid' | 'mediaCallIds'>>,
		user: IRegisterUser,
		options: { createDiscussion: boolean },
	): Promise<IGroupVideoConference | null>;
}
