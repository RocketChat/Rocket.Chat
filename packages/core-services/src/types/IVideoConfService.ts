import type {
	IMatrixRTCMembership,
	IRoom,
	IStats,
	IUser,
	IVoIPVideoConference,
	VideoConference,
	JoinableVideoConference,
	VideoConferenceCapabilities,
	VideoConferenceChatAccess,
	VideoConferenceChatAccessMode,
	VideoConferenceCreateData,
	VideoConferenceFederation,
	VideoConferenceInstructions,
	VideoConferenceMemberFederation,
} from '@rocket.chat/core-typings';
import type { InsertionModel } from '@rocket.chat/model-typings';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import type * as UiKit from '@rocket.chat/ui-kit';

/** What a federated room says about the members other servers have in its call. */
export type AnnouncedRemoteMemberships = {
	memberships: Omit<IMatrixRTCMembership, '_id' | '_updatedAt' | 'callId' | 'local'>[];
	/** The memberships this server recorded that the room no longer announces. */
	goneIds: IMatrixRTCMembership['_id'][];
};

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
		options?: { ring?: boolean },
	): Promise<IUser['_id'][]>;
	declineCall(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	leaveCall(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	renewPresence(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void>;
	expirePresenceLeases(now?: Date): Promise<void>;
	ringMember(uid: IUser['_id'], callId: VideoConference['_id'], memberId: IUser['_id']): Promise<boolean>;
	listJoinableCalls(uid: IUser['_id']): Promise<JoinableVideoConference[]>;
	getChatAccess(uid: IUser['_id'], callId: VideoConference['_id']): Promise<VideoConferenceChatAccess>;
	shareChatWithMembers(uid: IUser['_id'], callId: VideoConference['_id'], mode: VideoConferenceChatAccessMode): Promise<IRoom['_id']>;

	renameCall(uid: IUser['_id'], callId: VideoConference['_id'], title: string): Promise<void>;
	/** Records where a member of a federated conference publishes, and tells the conference's clients when it changed. */
	setMemberFederation(callId: VideoConference['_id'], uid: IUser['_id'], federation: VideoConferenceMemberFederation): Promise<void>;
	/**
	 * Mirrors a federated room's MatrixRTC session in its conference: starts one for members of other servers when none
	 * is running and calls in federated rooms are on, and joins them to and leaves them from the roster as their
	 * memberships come and go, after recording what the room says of them, if given. Returns the conference, if there
	 * is one.
	 */
	syncFederatedSession(
		rid: IRoom['_id'],
		session: VideoConferenceFederation,
		announced?: AnnouncedRemoteMemberships,
	): Promise<VideoConference['_id'] | undefined>;
	/** Forgets the MatrixRTC memberships that ran out, and lets the conferences they were in follow. */
	expireFederatedMemberships(now?: Date): Promise<void>;
	/** Ends the federated conferences everyone left, whose ending this server did not get to. */
	endAbandonedFederatedCalls(now?: Date): Promise<void>;
	/** Rings this server's users, as any ring does, for a member of another server calling them in a federated conference. */
	ringFromFederation(callId: VideoConference['_id'], callerId: IUser['_id'], uids: IUser['_id'][]): Promise<void>;
	/** Shows this server's members of a federated conference a reaction from a member of another server. */
	broadcastFederatedReaction(callId: VideoConference['_id'], uid: IUser['_id'], emoji: string, reactionId: string): Promise<void>;
	createVoIP(data: InsertionModel<IVoIPVideoConference>): Promise<IVoIPVideoConference['_id'] | undefined>;
}
