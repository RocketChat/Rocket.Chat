import crypto from 'crypto';

import { Apps } from '@rocket.chat/apps';
import type { AppVideoConfProviderManager } from '@rocket.chat/apps/dist/server/managers/AppVideoConfProviderManager';
import type { VideoConfData, VideoConfDataExtended } from '@rocket.chat/apps-engine/definition/videoConfProviders';
import type { IVideoConfService, VideoConferenceJoinOptions } from '@rocket.chat/core-services';
import { api, ServiceClassInternal, Message, Presence, Room } from '@rocket.chat/core-services';
import type {
	IDirectVideoConference,
	ILivechatVideoConference,
	IRoom,
	IUser,
	VideoConferenceInstructions,
	DirectCallInstructions,
	ConferenceInstructions,
	LivechatInstructions,
	AtLeast,
	IGroupVideoConference,
	IVideoConference,
	IVideoConferenceProviderParticipant,
	IVideoConferenceUser,
	IMessage,
	IStats,
	VideoConference,
	VideoConferenceCapabilities,
	JoinableVideoConference,
	VideoConferenceChatAccess,
	VideoConferenceChatAccessMode,
	VideoConferenceCreateData,
	Optional,
	ExternalVideoConference,
	IVoIPVideoConference,
	RequiredField,
	IRegisterUser,
	IScheduledConference,
	ConferenceSchedulingOptions,
	ConferenceSchedulingParticipant,
	ConferenceScheduleRequest,
	ScheduledConferenceInvitation,
} from '@rocket.chat/core-typings';
import {
	getUserDisplayName,
	UserStatus,
	VideoConferenceStatus,
	hasJoinedVideoConference,
	isDirectVideoConference,
	isInVideoConference,
	isGroupVideoConference,
	isLivechatVideoConference,
} from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import type { InsertionModel } from '@rocket.chat/model-typings';
import { Users, VideoConference as VideoConferenceModel, Rooms, Messages, Subscriptions, ScheduledConferences } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import { wrapExceptions } from '@rocket.chat/tools';
import type * as UiKit from '@rocket.chat/ui-kit';
import { Meteor } from 'meteor/meteor';

import { RoomMemberActions } from '../../../definition/IRoomTypeConfig';
import { resolveChatAccessMode } from '../../../lib/videoConference/chatAccess';
import { conferenceNameFor } from '../../../lib/videoConference/conferenceName';
import { availabilityErrors, CALL_FACES_SHOWN, EMPTY_CALL_GRACE_MS, shouldRingRecipients } from '../../../lib/videoConference/constants';
import { canRingConferenceMember, isUnaskedConferenceMember } from '../../../lib/videoConference/memberStatus';
import { expiredPresenceLeases, INFERRED_LEAVE_REASONS } from '../../../lib/videoConference/presence';
import { readSecondaryPreferred } from '../../database/readSecondaryPreferred';
import { db } from '../../database/utils';
import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { hasAtLeastOnePermissionAsync, hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { callbacks } from '../../lib/callbacks';
import { i18n } from '../../lib/i18n';
import { isRoomCompatibleWithVideoConfRinging } from '../../lib/isRoomCompatibleWithVideoConfRinging';
import { RocketChatAssets } from '../../lib/media/assets';
import { sendMessage } from '../../lib/messages/sendMessage';
import { follow } from '../../lib/messaging/threads/functions';
import { metrics } from '../../lib/metrics/lib/metrics';
import { Push } from '../../lib/notifications/push/push';
import PushNotification from '../../lib/notifications/push-config/lib/PushNotification';
import { notifyOnMessageChange } from '../../lib/notifyListener';
import { createRoom } from '../../lib/rooms/createRoom';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';
import type { SchedulingProfile } from '../../lib/schedulingProfiles';
import { SCHEDULING_PROFILES } from '../../lib/schedulingProfiles';
import { updateCounter } from '../../lib/statistics/functions/updateStatsCounter';
import { getUserAvatarURL } from '../../lib/utils/getUserAvatarURL';
import { getUserPreference } from '../../lib/utils/lib/getUserPreference';
import { videoConfProviders } from '../../lib/videoConfProviders';
import { videoConfTypes } from '../../lib/videoConfTypes';
import { addUsersToRoomMethod } from '../../meteor-methods/rooms/addUsersToRoom';
import { settings } from '../../settings';

const logger = new Logger('VideoConference');

/** How many people a persistent chat discussion's name lists before the rest are only counted. */
const DISCUSSION_NAME_PEOPLE_SHOWN = 3;

const MAX_SIP_ALIAS_ATTEMPTS = 20;

const NO_SCHEDULING: ConferenceSchedulingOptions = { canSchedule: false, profiles: [] };

const isDuplicateKeyError = (err: unknown): boolean => err instanceof Error && err.message.includes('E11000');

export class VideoConfService extends ServiceClassInternal implements IVideoConfService {
	protected name = 'video-conference';

	// VideoConference.create: Start a video conference using the type and provider specified as arguments
	public async create(
		{ type, rid, createdBy, providerName, ...data }: VideoConferenceCreateData,
		useAppUser = true,
	): Promise<VideoConferenceInstructions> {
		return wrapExceptions(async () => {
			const room = await Rooms.findOneById<Pick<IRoom, '_id' | 't' | 'uids' | 'name' | 'fname'>>(rid, {
				projection: { t: 1, uids: 1, name: 1, fname: 1 },
			});

			if (!room) {
				throw new Error('invalid-room');
			}

			const user = await Users.findOneById<IUser>(createdBy);
			if (!user) {
				throw new Error('failed-to-load-own-data');
			}

			if (type === 'direct') {
				if (!isRoomCompatibleWithVideoConfRinging(room.t, room.uids)) {
					throw new Error('type-and-room-not-compatible');
				}

				return this.startDirect(providerName, user, room, data);
			}

			if (type === 'livechat') {
				return this.startLivechat(providerName, user, rid);
			}

			const title = (data as Partial<IGroupVideoConference>).title || room.fname || room.name || '';
			return this.startGroup(providerName, user, room._id, title, data, useAppUser);
		}).catch((err) => {
			logger.error({
				name: 'Error on VideoConf.create',
				err,
			});
			throw err;
		});
	}

	// VideoConference.start: Detect the desired type and provider then start a video conference using them
	public async start(
		caller: IUser['_id'],
		rid: string,
		{ title, allowRinging }: { title?: string; allowRinging?: boolean },
	): Promise<VideoConferenceInstructions> {
		return wrapExceptions(async () => {
			const providerName = await this.getValidatedProvider();
			const initialData = await this.getTypeForNewVideoConference(rid, Boolean(allowRinging));

			const data = {
				...initialData,
				createdBy: caller,
				rid,
				providerName,
			};

			if (data.type === 'videoconference') {
				data.title = title;
			}

			return this.create(data, false);
		}).catch((err) => {
			logger.error({
				name: 'Error on VideoConf.start',
				err,
			});
			throw err;
		});
	}

	public async join(uid: IUser['_id'] | undefined, callId: VideoConference['_id'], options: VideoConferenceJoinOptions): Promise<string> {
		return wrapExceptions(async () => {
			const call = await VideoConferenceModel.findOneById(callId);
			if (!call || call.endedAt || !videoConfTypes.isCallManagedByApp(call)) {
				throw new Error('invalid-call');
			}

			let user: Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'> | null = null;

			if (uid) {
				user = await Users.findOneById<Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'>>(uid, {
					projection: { name: 1, username: 1, avatarETag: 1 },
				});
				if (!user) {
					throw new Error('failed-to-load-own-data');
				}
			}

			if (call.providerName === 'jitsi') {
				updateCounter({ settingsId: 'Jitsi_Click_To_Join_Count' });
			}

			return this.joinCall(call, user || undefined, options);
		}).catch((err) => {
			logger.error({
				name: 'Error on VideoConf.join',
				err,
			});
			throw err;
		});
	}

	public async getInfo(callId: VideoConference['_id'], uid: IUser['_id'] | undefined): Promise<UiKit.ModalSurfaceLayout> {
		const call = await VideoConferenceModel.findOneById(callId);
		if (!call) {
			throw new Error('invalid-call');
		}

		if (!videoConfTypes.isCallManagedByApp(call)) {
			return [];
		}

		if (!videoConfProviders.isProviderAvailable(call.providerName)) {
			throw new Error('video-conf-provider-unavailable');
		}

		let user: Pick<Required<IUser>, '_id' | 'username' | 'name' | 'avatarETag'> | null = null;

		if (uid) {
			user = await Users.findOneById<Pick<Required<IUser>, '_id' | 'username' | 'name' | 'avatarETag'>>(uid, {
				projection: { name: 1, username: 1, avatarETag: 1 },
			});
			if (!user) {
				throw new Error('failed-to-load-own-data');
			}
		}

		// Only a provider supplied by an app has an app to ask; the apps engine throws for a built-in one.
		if (!this.isEmbeddedProvider(call.providerName)) {
			const blocks = await this.getBlocks(call.providerName, call, user || undefined).catch((e) => {
				throw new Error(e);
			});

			if (blocks?.length) {
				return blocks as UiKit.ModalSurfaceLayout;
			}
		}

		// A call held in our own window has no URL to offer, so it says who is in it instead.
		if (!call.url) {
			return [
				{
					blockId: 'videoconf-info',
					type: 'section',
					text: {
						type: 'mrkdwn',
						text: i18n.t('__count__people_in_the_call', { count: call.users.filter(isInVideoConference).length }),
					},
				},
			];
		}

		return [
			{
				blockId: 'videoconf-info',
				type: 'section',
				text: {
					type: 'mrkdwn',
					text: `**${i18n.t('Video_Conference_Url')}**: ${call.url}`,
				},
			},
		];
	}

	private async getBlocks(providerName: string, call: any, user?: any) {
		const provider = videoConfProviders.getVideoConfProviderHandler(providerName);
		if (provider) {
			return provider.getVideoConferenceInfo(call, user);
		}

		return (await this.getProviderManager()).getVideoConferenceInfo(call.providerName, call, user || undefined);
	}

	public async cancel(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId);
		if (!call || !isDirectVideoConference(call)) {
			throw new Error('invalid-call');
		}

		if (call.status !== VideoConferenceStatus.CALLING || call.endedBy || call.endedAt) {
			throw new Error('invalid-call-status');
		}

		const user = await Users.findOneById(uid);
		if (!user) {
			throw new Error('failed-to-load-own-data');
		}

		await VideoConferenceModel.setDataById(callId, {
			ringing: false,
			status: VideoConferenceStatus.DECLINED,
			endedAt: new Date(),
			endedBy: {
				_id: user._id,
				name: user.name as string,
				username: user.username as string,
			},
		});

		await this.runVideoConferenceChangedEvent(callId);
		this.notifyVideoConfUpdate(call.rid, call._id);

		await this.sendAllPushNotifications(call._id);
	}

	public async get(callId: VideoConference['_id']): Promise<Omit<VideoConference, 'providerData'> | null> {
		return VideoConferenceModel.findOneById<Omit<VideoConference, 'providerData'>>(callId, { projection: { providerData: 0 } });
	}

	public async getUnfiltered(callId: VideoConference['_id']): Promise<VideoConference | null> {
		return VideoConferenceModel.findOneById(callId);
	}

	public async list(
		roomId: IRoom['_id'],
		pagination: { offset?: number; count?: number } = {},
	): Promise<PaginatedResult<{ data: VideoConference[] }>> {
		const { cursor, totalCount } = VideoConferenceModel.findPaginatedByRoomId(roomId, pagination);

		const [data, total] = await Promise.all([cursor.toArray(), totalCount]);

		return {
			data,
			offset: pagination.offset || 0,
			count: data.length,
			total,
		};
	}

	public async setProviderData(callId: VideoConference['_id'], data: VideoConference['providerData'] | undefined): Promise<void> {
		await VideoConferenceModel.setProviderDataById(callId, data);
	}

	public async setEndedBy(callId: VideoConference['_id'], endedBy: IUser['_id']): Promise<void> {
		const user = await Users.findOneById<Required<Pick<IUser, '_id' | 'username' | 'name'>>>(endedBy, {
			projection: { username: 1, name: 1 },
		});
		if (!user) {
			throw new Error('Invalid User');
		}

		await VideoConferenceModel.setEndedById(callId, {
			_id: user._id,
			username: user.username,
			name: user.name,
		});
	}

	public async setEndedAt(callId: VideoConference['_id'], endedAt: Date): Promise<void> {
		await VideoConferenceModel.setEndedById(callId, undefined, endedAt);
	}

	public async setStatus(callId: VideoConference['_id'], status: VideoConference['status']): Promise<void> {
		switch (status) {
			case VideoConferenceStatus.ENDED:
				return this.endCall(callId);
			case VideoConferenceStatus.EXPIRED:
				return this.expireCall(callId);
		}

		await VideoConferenceModel.setStatusById(callId, status);
	}

	public async addUser(callId: VideoConference['_id'], userId?: IUser['_id'], ts?: Date): Promise<void> {
		const call = await this.get(callId);
		if (!call) {
			throw new Error('Invalid video conference');
		}

		if (!userId) {
			if (call.type === 'videoconference') {
				return this.addAnonymousUser(call as Omit<IGroupVideoConference, 'providerData'>);
			}

			throw new Error('Invalid User');
		}

		const user = await Users.findOneById<Required<Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'>>>(userId, {
			projection: { username: 1, name: 1, avatarETag: 1 },
		});
		if (!user) {
			throw new Error('Invalid User');
		}

		await this.addUserToCall(call, {
			_id: user._id,
			username: user.username,
			name: user.name,
			avatarETag: user.avatarETag,
			ts: ts || new Date(),
		});
	}

	public async listProviders(): Promise<{ key: string; label: string }[]> {
		return videoConfProviders.getAllProviders();
	}

	public async listProviderCapabilities(providerName: string): Promise<VideoConferenceCapabilities> {
		return videoConfProviders.getProviderCapabilities(providerName) || {};
	}

	public async listCapabilities(): Promise<{ providerName: string; capabilities: VideoConferenceCapabilities }> {
		const providerName = await this.getValidatedProvider();

		return {
			providerName,
			capabilities: videoConfProviders.getProviderCapabilities(providerName) || {},
		};
	}

	public async declineLivechatCall(callId: VideoConference['_id']): Promise<boolean> {
		const call = await this.getUnfiltered(callId);

		if (!isLivechatVideoConference(call)) {
			return false;
		}

		if (call.messages.started) {
			const name =
				(settings.get<boolean>('UI_Use_Real_Name') ? call.createdBy.name : call.createdBy.username) || call.createdBy.username || '';
			const text = i18n.t('video_livechat_missed', { username: name });
			await Messages.setBlocksById(call.messages.started, [this.buildMessageBlock(text)]);

			await notifyOnMessageChange({
				id: call.messages.started,
			});
		}

		await VideoConferenceModel.setDataById(call._id, {
			status: VideoConferenceStatus.DECLINED,
			endedAt: new Date(),
		});

		return true;
	}

	public async diagnoseProvider(uid: string, rid: string, providerName?: string): Promise<string | undefined> {
		try {
			if (providerName) {
				await this.validateProvider(providerName);
			} else {
				await this.getValidatedProvider();
			}
		} catch (error: unknown) {
			if (error instanceof Error) {
				await this.createEphemeralMessage(uid, rid, error.message);
				return error.message;
			}
		}
	}

	public async getStatistics(): Promise<IStats['videoConf']> {
		const options = {
			readPreference: readSecondaryPreferred(db),
		};

		const [videoConferenceStarted, videoConferenceEnded, directCalling, directStarted, directEnded, livechatStarted, livechatEnded] =
			await Promise.all([
				VideoConferenceModel.countByTypeAndStatus('videoconference', VideoConferenceStatus.STARTED, options),
				VideoConferenceModel.countByTypeAndStatus('videoconference', VideoConferenceStatus.ENDED, options),
				VideoConferenceModel.countByTypeAndStatus('direct', VideoConferenceStatus.CALLING, options),
				VideoConferenceModel.countByTypeAndStatus('direct', VideoConferenceStatus.STARTED, options),
				VideoConferenceModel.countByTypeAndStatus('direct', VideoConferenceStatus.ENDED, options),
				VideoConferenceModel.countByTypeAndStatus('livechat', VideoConferenceStatus.STARTED, options),
				VideoConferenceModel.countByTypeAndStatus('livechat', VideoConferenceStatus.ENDED, options),
			]);

		return {
			videoConference: {
				started: videoConferenceStarted,
				ended: videoConferenceEnded,
			},
			direct: {
				calling: directCalling,
				started: directStarted,
				ended: directEnded,
			},
			livechat: {
				started: livechatStarted,
				ended: livechatEnded,
			},
			settings: {
				provider: settings.get<string>('VideoConf_Default_Provider'),
				dms: settings.get<boolean>('VideoConf_Enable_DMs'),
				channels: settings.get<boolean>('VideoConf_Enable_Channels'),
				groups: settings.get<boolean>('VideoConf_Enable_Groups'),
				teams: settings.get<boolean>('VideoConf_Enable_Teams'),
			},
		};
	}

	public async validateAction(
		action: string,
		caller: IUser['_id'],
		{ callId, uid, rid }: { callId: VideoConference['_id']; uid: IUser['_id']; rid: IRoom['_id'] },
	): Promise<boolean> {
		if (!callId || !uid || !rid) {
			return false;
		}

		if (!(await canAccessRoomIdAsync(rid, caller)) || (caller !== uid && !(await canAccessRoomIdAsync(rid, uid)))) {
			return false;
		}

		const call = await VideoConferenceModel.findOneById<Pick<VideoConference, '_id' | 'status' | 'endedAt' | 'createdBy'>>(callId, {
			projection: { status: 1, endedAt: 1, createdBy: 1 },
		});

		if (!call) {
			return false;
		}

		if (action === 'end') {
			return true;
		}

		if (call.endedAt || call.status > VideoConferenceStatus.STARTED) {
			// If the caller is still calling about a call that has already ended, notify it
			if (action === 'call' && caller === call.createdBy._id) {
				this.notifyUser(call.createdBy._id, 'end', { rid, uid, callId });
			}

			return false;
		}

		return true;
	}

	public async createVoIP(data: InsertionModel<IVoIPVideoConference>): Promise<IVoIPVideoConference['_id'] | undefined> {
		return wrapExceptions(async () => VideoConferenceModel.createVoIP(data)).catch((err) => {
			logger.error({
				name: 'Error on VideoConf.createVoIP',
				err,
			});
			throw err;
		});
	}

	private notifyUser(
		userId: IUser['_id'],
		action: string,
		params: { uid: IUser['_id']; rid: IRoom['_id']; callId: VideoConference['_id'] },
	): void {
		void api.broadcast('user.video-conference', { userId, action, params });
	}

	private notifyVideoConfUpdate(rid: IRoom['_id'], callId: VideoConference['_id']): void {
		void api.broadcast('room.video-conference', { rid, callId });
	}

	/** Whether the provider runs the call inside Rocket.Chat rather than at a page of its own. */
	private isEmbeddedProvider(providerName: string): boolean {
		return videoConfProviders.getProviderCapabilities(providerName)?.embedded === true;
	}

	/** Whether the provider's own report of who is connected is what decides who is in the call. */
	private hasProviderPresence(providerName: string): boolean {
		return videoConfProviders.getProviderCapabilities(providerName)?.providerPresence === true;
	}

	private supportsPersistentChat(providerName: string): boolean {
		return videoConfProviders.getProviderCapabilities(providerName)?.persistentChat === true;
	}

	private notifyConferenceUpdate(callId: VideoConference['_id']): void {
		void api.broadcast('video-conference.updated', { callId });
	}

	private async endCall(callId: VideoConference['_id']): Promise<void> {
		const call = await this.getUnfiltered(callId);
		if (!call) {
			return;
		}

		await VideoConferenceModel.setDataById(call._id, { endedAt: new Date(), status: VideoConferenceStatus.ENDED });
		await this.runVideoConferenceChangedEvent(call._id);
		this.notifyVideoConfUpdate(call.rid, call._id);

		// The ongoing-calls list is refreshed by this broadcast and nothing else: a call that ends without one
		// stays listed.
		if (this.runsInOurCallWindow(call.providerName)) {
			await this.notifyCallAndRoomUsers(call, 'end', {
				callId: call._id,
				rid: call.rid,
				uid: call.createdBy._id,
			});
		}

		if (this.isEmbeddedProvider(call.providerName) || this.hasProviderPresence(call.providerName)) {
			// Ending the call ends it for whoever was still in it, and each of them is owed their status back. Nobody
			// else reports their departure: the call is over, so there is no leave left to arrive. Only embedded
			// joins and provider-reported connections claim busy in the first place, so only they have anything to
			// give back.
			await Promise.all(call.users.filter(isInVideoConference).map(({ _id }) => this.releaseBusyForCall(_id)));
		}

		if (call.type === 'direct') {
			return this.endDirectCall(call);
		}
	}

	private async expireCall(callId: VideoConference['_id']): Promise<void> {
		const call = await this.getUnfiltered(callId);
		if (!call) {
			return;
		}

		await VideoConferenceModel.setDataById(call._id, { endedAt: new Date(), status: VideoConferenceStatus.EXPIRED });
	}

	private async endDirectCall(call: IDirectVideoConference): Promise<void> {
		const params = { rid: call.rid, uid: call.createdBy._id, callId: call._id };

		// Notify the caller that the call was ended by the server
		this.notifyUser(call.createdBy._id, 'end', params);

		// If the callee hasn't joined the call yet, notify them that it has already ended
		const subscriptions = await Subscriptions.findByRoomIdAndNotUserId(call.rid, call.createdBy._id, {
			projection: { 'u._id': 1, '_id': 0 },
		}).toArray();

		for (const subscription of subscriptions) {
			// Skip notifying users that already joined the call. Actually joined: an embedded callee is on the
			// roster from the moment they are called, so mere membership would swallow the 'end' that is meant
			// to stop their ringing.
			const member = call.users.find(({ _id }) => _id === subscription.u._id);
			if (member && hasJoinedVideoConference(member)) {
				continue;
			}

			this.notifyUser(subscription.u._id, 'end', params);
		}
	}

	/**
	 * What the thread on a call's message should be called, or nothing where the question doesn't arise: a call
	 * whose chat is not a thread, a direct call, or a group call nobody named.
	 */
	private threadTitleFor(call: VideoConference): string {
		if (!isGroupVideoConference(call) || !this.chatLivesInAThread()) {
			return '';
		}

		return call.title?.trim() || '';
	}

	private async getTypeForNewVideoConference(
		rid: IRoom['_id'],
		allowRinging: boolean,
	): Promise<AtLeast<VideoConferenceCreateData, 'type'>> {
		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 't'>>(rid, {
			projection: { t: 1 },
		});

		if (!room) {
			throw new Error('invalid-room');
		}

		return videoConfTypes.getTypeForRoom(room, allowRinging);
	}

	private async createMessage(call: VideoConference, createdBy?: IUser, customBlocks?: IMessage['blocks']): Promise<IMessage['_id']> {
		const record = {
			t: 'videoconf',
			// Names the thread, which takes its title from this parent. Invisible in the room itself: a message
			// carrying blocks renders those and never its text. Falls back to the localised name rather than an
			// empty string, which is what made a new conference arrive as an empty notification (#41156).
			msg:
				this.threadTitleFor(call) ||
				i18n.t('Video_Conference', {
					lng: createdBy?.language || settings.get('Language') || 'en',
				}),
			groupable: false,
			blocks: customBlocks || [this.buildVideoConfBlock(call._id)],
		} satisfies Partial<IMessage>;

		const room = await Rooms.findOneById(call.rid);
		const appId = videoConfProviders.getProviderAppId(call.providerName);
		const user = createdBy || (appId && (await Users.findOneByAppId(appId))) || (await Users.findOneById('rocket.cat'));

		const message = await sendMessage(user, record, room);

		if (!message) {
			throw new Error('failed-to-create-message');
		}

		return message._id;
	}

	/**
	 * Whether this call happens inside a window of ours, rather than being handed off to a page we don't run.
	 *
	 * True for a provider that renders inside Rocket.Chat, and true for *any* provider once the conference window
	 * is enabled — an iframed provider renders inside our page, so our code is alive there either way.
	 */
	private runsInOurCallWindow(providerName: string): boolean {
		return (
			videoConfProviders.getProviderCapabilities(providerName)?.embedded === true ||
			settings.get<boolean>('VideoConf_Conference_Window_Enabled') === true
		);
	}

	private async validateProvider(providerName: string): Promise<void> {
		// There is no app behind a built-in provider, so the apps-engine manager has nothing to ask. Core only
		// registers one once its settings are complete, which makes its presence the configured signal.
		if (this.isEmbeddedProvider(providerName)) {
			return;
		}
		const configured = await this.isFullyConfigured(providerName);
		if (!configured) {
			throw new Error(availabilityErrors.NOT_CONFIGURED);
		}
	}

	private async isFullyConfigured(providerName: string): Promise<boolean> {
		const provider = videoConfProviders.getVideoConfProviderHandler(providerName);
		if (provider) {
			return provider.isFullyConfigured();
		}

		const manager = await this.getProviderManager();
		const configured = await manager.isFullyConfigured(providerName).catch(() => false);

		return configured;
	}

	private async getValidatedProvider(): Promise<string> {
		if (!videoConfProviders.hasAnyProvider()) {
			throw new Error(availabilityErrors.NO_APP);
		}

		const providerName = videoConfProviders.getActiveProvider();
		if (!providerName) {
			throw new Error(availabilityErrors.NOT_ACTIVE);
		}

		await this.validateProvider(providerName);

		return providerName;
	}

	private async createEphemeralMessage(uid: string, rid: string, i18nKey: string): Promise<void> {
		const user = await Users.findOneById<Pick<IUser, 'language' | 'roles'>>(uid, { projection: { language: 1, roles: 1 } });
		const language = user?.language || settings.get<string>('Language') || 'en';
		const key = user?.roles.includes('admin') ? `admin-${i18nKey}` : i18nKey;
		const msg = i18n.t(key, {
			lng: language,
		});

		void api.broadcast('notify.ephemeralMessage', uid, rid, {
			msg,
		});
	}

	private async createLivechatMessage(call: ILivechatVideoConference, user: IUser, url: string): Promise<IMessage['_id']> {
		const username = (settings.get<boolean>('UI_Use_Real_Name') ? user.name : user.username) || user.username || '';
		const text = i18n.t('video_livechat_started', {
			username,
		});

		return this.createMessage(call, user, [
			this.buildMessageBlock(text),
			{
				type: 'actions',
				appId: 'videoconf-core',
				blockId: call._id,
				elements: [
					{
						appId: 'videoconf-core',
						blockId: call._id,
						actionId: 'joinLivechat',
						type: 'button',
						text: {
							type: 'plain_text',
							text: i18n.t('Join_call'),
							emoji: true,
						},
						url,
					},
				],
			},
		]);
	}

	private buildVideoConfBlock(callId: string): UiKit.MessageSurfaceLayout[number] {
		return {
			type: 'video_conf',
			blockId: callId,
			callId,
			appId: 'videoconf-core',
		};
	}

	private buildMessageBlock(text: string): UiKit.MessageSurfaceLayout[number] {
		return {
			type: 'section',
			appId: 'videoconf-core',
			text: {
				type: 'mrkdwn',
				text: `${text}`,
			},
		};
	}

	private async sendPushNotification(
		call: AtLeast<IDirectVideoConference, 'createdBy' | 'rid' | '_id' | 'status'>,
		calleeId: IUser['_id'],
	): Promise<void> {
		if (
			settings.get('Push_enable') !== true ||
			settings.get('VideoConf_Mobile_Ringing') !== true ||
			!(await getUserPreference(calleeId, 'enableMobileRinging'))
		) {
			return;
		}

		await Push.send({
			from: 'push',
			badge: 0,
			sound: 'ringtone.mp3',
			priority: 10,
			title: `@${call.createdBy.username}`,
			text: i18n.t('Video_Conference'),
			payload: {
				host: Meteor.absoluteUrl(),
				rid: call.rid,
				notificationType: 'videoconf',
				caller: call.createdBy,
				avatar: getUserAvatarURL(call.createdBy.username),
				status: call.status,
				callId: call._id,
			},
			userId: calleeId,
			notId: PushNotification.getNotificationId(`${call.rid}|${call._id}`),
			gcm: {
				style: 'inbox',
				image: RocketChatAssets.getURL('Assets_favicon_192'),
			},
			apn: {
				category: 'VIDEOCONF',
			},
		});

		metrics.notificationsSent.inc({ notification_type: 'mobile' });
		metrics.notificationsSentTotal.inc({ notification_type: 'mobile' });
	}

	private async sendAllPushNotifications(callId: VideoConference['_id']): Promise<void> {
		if (settings.get('Push_enable') !== true || settings.get('VideoConf_Mobile_Ringing') !== true) {
			return;
		}

		const call = await VideoConferenceModel.findOneById<Pick<VideoConference, 'createdBy' | 'rid' | '_id' | 'users' | 'status'>>(callId, {
			projection: { createdBy: 1, rid: 1, users: 1, status: 1 },
		});

		if (!call) {
			return;
		}

		const subscriptions = Subscriptions.findByRoomIdAndNotUserId(call.rid, call.createdBy._id, {
			projection: { 'u._id': 1, '_id': 0 },
		});

		for await (const subscription of subscriptions) {
			await this.sendPushNotification(call, subscription.u._id);
		}
	}

	private async startDirect(
		providerName: string,
		user: IUser,
		{ _id: rid, uids }: AtLeast<IRoom, '_id' | 'uids'>,
		extraData?: Partial<IDirectVideoConference>,
	): Promise<DirectCallInstructions> {
		const calleeId = uids?.filter((uid) => uid !== user._id).pop();
		if (!calleeId) {
			// Are you trying to call yourself?
			throw new Error('invalid-call-target');
		}

		const callId = await VideoConferenceModel.createDirect({
			...extraData,
			rid,
			createdBy: {
				_id: user._id,
				name: user.name as string,
				username: user.username as string,
			},
			providerName,
		});

		await this.maybeAddSipAliasToCall(callId, providerName);

		await this.runNewVideoConferenceEvent(callId);

		const isEmbedded = this.isEmbeddedProvider(providerName);

		// Being called makes you a member, so "still ringing" can be told from "nobody was called" and a missed
		// call leaves a history entry. Only where the ring waits for the caller: a callee rung at creation has
		// always entered `users` by answering, and doing it earlier rewrites the history clients build from it.
		if (this.runsInOurCallWindow(providerName)) {
			await this.addAbsentMember(callId, calleeId);
		}

		if (settings.get<boolean>('VideoConf_Persistent_Chat_Create_Discussion')) {
			await this.maybeCreateDiscussion(callId, user);
		}

		const call = (await this.getUnfiltered(callId)) as IDirectVideoConference | null;
		if (!call) {
			throw new Error('failed-to-create-direct-call');
		}
		// Embedded providers (LiveKit) don't have an external URL to open —
		// the call is rendered inline. Skip URL generation for them.
		if (!isEmbedded) {
			const url = await this.generateNewUrl(call);
			await VideoConferenceModel.setUrlById(callId, url);
		}

		const messageId = await this.createMessage(call, user);
		call.messages.started = messageId;
		await VideoConferenceModel.setMessageById(callId, 'started', messageId);

		// Auto-follow the thread for anyone who joined between call creation and message creation.
		await this.autoFollowCallThreadForAllParticipants(call);

		// After 40 seconds if the status is still "calling", we cancel the call automatically.
		setTimeout(async () => {
			try {
				const call = await VideoConferenceModel.findOneById<IDirectVideoConference>(callId);

				if (call) {
					await this.endDirectCall(call);
					if (call.status !== VideoConferenceStatus.CALLING) {
						return;
					}

					await this.cancel(user._id, callId);
				}
			} catch {
				// Ignore errors on this timeout
			}
		}, 40000);

		// Where the ring waits for the caller, so does the push — `ringCalleeOnCallerArrival` sends it, and
		// pushing here as well buzzes the callee twice for one call.
		if (!this.runsInOurCallWindow(providerName)) {
			await this.sendPushNotification(call, calleeId);
		}

		return {
			type: 'direct',
			callId,
			calleeId,
		};
	}

	/**
	 * Everyone the end of a call concerns, which is not the same as everyone in its room.
	 *
	 * Conference membership grants no room access, so members with no subscription have to be added to the
	 * room's audience explicitly. Only the end is broadcast this way.
	 */
	private async notifyCallAndRoomUsers(
		call: AtLeast<VideoConference, '_id' | 'rid' | 'users'>,
		action: string,
		params: { uid: IUser['_id']; rid: IRoom['_id']; callId: VideoConference['_id'] },
	): Promise<void> {
		const roomMemberIds = (await Subscriptions.findByRoomId(call.rid, { projection: { 'u._id': 1 } }).toArray()).map(({ u }) => u._id);
		const recipients = new Set([...roomMemberIds, ...call.users.map(({ _id }) => _id)]);

		recipients.forEach((userId) => this.notifyUser(userId, action, params));
	}

	private async notifyUsersOfRoom(
		rid: IRoom['_id'],
		uid: IUser['_id'],
		action: string,
		params: { uid: IUser['_id']; rid: IRoom['_id']; callId: VideoConference['_id'] },
	): Promise<void> {
		const subscriptions = Subscriptions.findByRoomIdAndNotUserId(rid, uid, {
			projection: { 'u._id': 1, '_id': 0 },
		});

		await subscriptions.forEach((subscription) => this.notifyUser(subscription.u._id, action, params));
	}

	/**
	 * A fresh eight-digit alias, never starting with a zero.
	 *
	 * Rejection-sampled rather than taken modulo the byte: 256 divides by neither 9 nor 10, so `value % 10`
	 * would make the low digits measurably likelier than the high ones. An alias is short and dialling one
	 * reaches a live conference, so an occasional discarded byte is worth not skewing the space.
	 */
	private makeSipAlias(): string {
		const result: number[] = [];
		const buffer = new Uint8Array(16);
		crypto.getRandomValues(buffer);

		let bufferIndex = 0;

		const nextByte = (): number => {
			if (bufferIndex >= buffer.length) {
				crypto.getRandomValues(buffer);
				bufferIndex = 0;
			}
			return buffer[bufferIndex++];
		};

		// 252 is the largest multiple of 9 at or below 256; anything above it is discarded rather than folded in.
		while (result.length === 0) {
			const value = nextByte();
			if (value < 252) {
				result.push((value % 9) + 1);
			}
		}

		// 250 is the same bound for 10, the remaining digits being allowed to be zero.
		while (result.length < 8) {
			const value = nextByte();
			if (value < 250) {
				result.push(value % 10);
			}
		}

		return result.join('');
	}

	/**
	 * Gives a call an alias, trying again on collision.
	 *
	 * The index is unique, so a number already in use comes back as a write error rather than quietly
	 * overwriting somebody else's conference — which is what makes retrying the whole of the collision
	 * handling. Giving up is not fatal: the call runs, it just cannot be dialled into.
	 */
	private async addSipAlias(callId: string, attempt = 0): Promise<string | null> {
		const alias = this.makeSipAlias();

		try {
			// The index only sees live conferences, and a booked alias stays held while nothing runs on it.
			if (!(await ScheduledConferences.findOneBySipAlias(alias, { projection: { _id: 1 } }))) {
				await VideoConferenceModel.setSipAliasById(callId, alias);
				return alias;
			}
		} catch (err) {
			if (!isDuplicateKeyError(err)) {
				logger.error({ msg: 'Failed to add Sip Alias to video conference', err });
				return null;
			}
		}

		if (attempt >= MAX_SIP_ALIAS_ATTEMPTS) {
			logger.error({ msg: 'Failed to generate a unique SIP alias for this conference.', callId });
			return null;
		}

		return this.addSipAlias(callId, attempt + 1);
	}

	/**
	 * Books a conference under a fresh alias, which it then holds for good.
	 *
	 * The booking's own index catches another booking, but a live conference can hold an alias that nothing
	 * booked, so that has to be asked separately.
	 */
	private async createScheduledConferenceWithSipAlias(
		data: Omit<IScheduledConference, '_id' | '_updatedAt' | 'createdAt' | 'sipAlias'>,
		attempt = 0,
	): Promise<Required<Pick<IScheduledConference, '_id' | 'sipAlias'>>> {
		const sipAlias = this.makeSipAlias();

		try {
			if (!(await VideoConferenceModel.findOneByProviderNameAndSipAlias('core.pexip', sipAlias, { projection: { _id: 1 } }))) {
				return { _id: await ScheduledConferences.create({ ...data, sipAlias }), sipAlias };
			}
		} catch (err) {
			if (!isDuplicateKeyError(err)) {
				throw err;
			}
		}

		if (attempt >= MAX_SIP_ALIAS_ATTEMPTS) {
			throw new Error('error-sip-alias-unavailable');
		}

		return this.createScheduledConferenceWithSipAlias(data, attempt + 1);
	}

	/** Only the internal Pexip provider can be dialled into, and only while the workspace asks for aliases. */
	private async maybeAddSipAliasToCall(callId: string, providerName: string): Promise<void> {
		if (providerName !== 'core.pexip') {
			return;
		}

		if (!settings.get('Pexip_Integration_SIP_AddAlias')) {
			return;
		}

		await this.addSipAlias(callId);
	}

	public async createEscalatedConference(
		data: Required<Pick<IGroupVideoConference, 'rid' | 'mediaCallIds'>>,
		user: IRegisterUser,
		{ createDiscussion }: { createDiscussion: boolean },
	): Promise<IGroupVideoConference | null> {
		logger.debug({
			msg: 'VideoConf.createEscalatedConference',
			rid: data.rid,
			mediaCallIds: data.mediaCallIds,
			uid: user._id,
		});

		try {
			const providerName = 'core.pexip';

			const { _id, name, username } = user;

			const callId = await VideoConferenceModel.createGroup({
				...data,
				// TODO: custom title
				title: 'Escalated Media Call',
				providerName,
				createdBy: {
					_id,
					name,
					username,
				},
			});

			await this.maybeAddSipAliasToCall(callId, providerName);
			if (createDiscussion) {
				await this.maybeCreateDiscussion(callId);
			}

			const call = await VideoConferenceModel.findOneById<IGroupVideoConference>(callId);
			if (!call) {
				return null;
			}

			const messageId = await this.createMessage(call, user);
			await VideoConferenceModel.setMessageById(callId, 'started', messageId);

			const result = await VideoConferenceModel.findOneById<IGroupVideoConference>(callId);
			return result;
		} catch (err) {
			logger.error({
				msg: 'Error on VideoConf.createEscalatedConference',
				err,
			});
			throw err;
		}
	}

	private async startGroup(
		providerName: string,
		user: IUser,
		rid: IRoom['_id'],
		title: string,
		extraData?: Partial<IGroupVideoConference>,
		useAppUser = true,
	): Promise<ConferenceInstructions> {
		const callId = await VideoConferenceModel.createGroup({
			...extraData,
			rid,
			title,
			createdBy: {
				_id: user._id,
				name: user.name as string,
				username: user.username as string,
			},
			providerName,
		});

		await this.maybeAddSipAliasToCall(callId, providerName);

		await this.runNewVideoConferenceEvent(callId);

		if (settings.get<boolean>('VideoConf_Persistent_Chat_Create_Discussion')) {
			await this.maybeCreateDiscussion(callId, user);
		}

		const call = (await this.getUnfiltered(callId)) as IGroupVideoConference | null;
		if (!call) {
			throw new Error('failed-to-create-group-call');
		}

		// An embedded call has no URL to hand off and announces itself as a banner in the room, so neither the
		// URL nor the ring applies.
		const isEmbedded = this.isEmbeddedProvider(providerName);
		if (!isEmbedded) {
			const url = await this.generateNewUrl(call);
			await VideoConferenceModel.setUrlById(callId, url);
			call.url = url;
		}

		const messageId = await this.createMessage(call, useAppUser ? undefined : user);
		call.messages.started = messageId;
		await VideoConferenceModel.setMessageById(callId, 'started', messageId);

		// Auto-follow the thread for anyone who joined between call creation and message creation.
		await this.autoFollowCallThreadForAllParticipants(call);

		if (call.ringing && !isEmbedded) {
			await this.notifyUsersOfRoom(rid, user._id, 'ring', { callId, rid, uid: call.createdBy._id });
		}

		return {
			type: 'videoconference',
			callId,
			rid,
		};
	}

	private async startLivechat(providerName: string, user: IUser, rid: IRoom['_id']): Promise<LivechatInstructions> {
		const callId = await VideoConferenceModel.createLivechat({
			rid,
			createdBy: {
				_id: user._id,
				name: user.name as string,
				username: user.username as string,
			},
			providerName,
		});

		const call = (await this.getUnfiltered(callId)) as ILivechatVideoConference | null;
		if (!call) {
			throw new Error('failed-to-create-livechat-call');
		}

		await this.runNewVideoConferenceEvent(callId);

		// Livechat conferences do not use discussions

		const joinUrl = await this.getUrl(call);
		const messageId = await this.createLivechatMessage(call, user, joinUrl);
		call.messages.started = messageId;
		await VideoConferenceModel.setMessageById(callId, 'started', messageId);

		// Auto-follow the thread for anyone who joined between call creation and message creation.
		await this.autoFollowCallThreadForAllParticipants(call);

		return {
			type: 'livechat',
			callId,
		};
	}

	public async joinCall(
		call: ExternalVideoConference,
		user: AtLeast<IUser, '_id' | 'username' | 'name' | 'avatarETag'> | undefined,
		options: VideoConferenceJoinOptions,
	): Promise<string> {
		// Awaited: the window refetches the call once this answers, and must find the arrival already recorded — the
		// broadcast announcing it can beat the window's subscription. Failing to record it still lets them in.
		await Promise.resolve(callbacks.runAsync('onJoinVideoConference', call._id, user?._id)).catch((err) => {
			logger.error({ msg: 'Failed to record a user joining a conference', callId: call._id, uid: user?._id, err });
		});

		await this.runOnUserJoinEvent(call._id, user as IVideoConferenceUser);

		// Arriving changes which calls are worth offering, so it is announced to the room and to the arriver's
		// own other sessions — which is what stops the app behind the call window offering them another.
		if (user && this.runsInOurCallWindow(call.providerName)) {
			await this.notifyUsersOfRoom(call.rid, user._id, 'started', {
				callId: call._id,
				rid: call.rid,
				uid: call.createdBy._id,
			});

			this.notifyUser(user._id, 'started', { callId: call._id, rid: call.rid, uid: call.createdBy._id });
		}

		// Embedded providers (LiveKit) don't return a URL — the client mounts the call inline via the embedded
		// provider's React tree, so the empty string is what tells it there is nothing to open. The roster
		// entry is the `onJoinVideoConference` callback's doing, fired above for every provider alike.
		if (this.isEmbeddedProvider(call.providerName)) {
			return '';
		}

		return this.getUrl(call, user, options);
	}

	private async getProviderManager(): Promise<AppVideoConfProviderManager> {
		if (!Apps.self?.isLoaded()) {
			throw new Error('apps-engine-not-loaded');
		}

		const manager = Apps.self?.getManager()?.getVideoConfProviderManager();
		if (!manager) {
			throw new Error(availabilityErrors.NO_APP);
		}

		return manager;
	}

	private async getRoomName(rid: string): Promise<string> {
		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 'name' | 'fname'>>(rid, { projection: { name: 1, fname: 1 } });

		return room?.fname || room?.name || rid;
	}

	private async generateNewUrl(call: ExternalVideoConference): Promise<string> {
		if (!videoConfProviders.isProviderAvailable(call.providerName)) {
			throw new Error('video-conf-provider-unavailable');
		}

		const provider = videoConfProviders.getVideoConfProviderHandler(call.providerName);
		if (provider) {
			// TODO: compensate for the getRoomName?
			return provider.generateUrl(call);
		}

		const title = isGroupVideoConference(call) ? call.title || (await this.getRoomName(call.rid)) : '';
		const callData: VideoConfData = {
			_id: call._id,
			type: call.type,
			rid: call.rid,
			createdBy: call.createdBy,
			title,
			providerData: call.providerData,
			discussionRid: call.discussionRid,
		};

		return (await this.getProviderManager()).generateUrl(call.providerName, callData);
	}

	private async getCallTitleForUser(call: VideoConference, userId?: IUser['_id']): Promise<string> {
		if (call.type === 'videoconference' && call.title) {
			return call.title;
		}

		if (userId) {
			const subscription = await Subscriptions.findOneByRoomIdAndUserId(call.rid, userId, { projection: { fname: 1, name: 1 } });
			if (subscription) {
				return subscription.fname || subscription.name;
			}
		}

		const room = await Rooms.findOneById(call.rid);
		return room?.fname || room?.name || 'Rocket.Chat';
	}

	private async getCallTitle(call: VideoConference): Promise<string> {
		if (call.type === 'videoconference') {
			if (call.title) {
				return call.title;
			}
		}

		const room = await Rooms.findOneById(call.rid);
		if (room) {
			if (room.t === 'd') {
				if (room.usernames?.length) {
					return room.usernames.join(', ');
				}
			} else if (room.fname) {
				return room.fname;
			} else if (room.name) {
				return room.name;
			}
		}

		return 'Rocket.Chat';
	}

	/** Narrows the call for a provider that takes a url, after `getUrl` has made sure there is one. */
	private requireCallUrl(call: ExternalVideoConference): asserts call is RequiredField<ExternalVideoConference, 'url'> {
		if (!call.url) {
			throw new Error('Call url is missing');
		}
	}

	private async getUrl(
		call: ExternalVideoConference,
		user?: AtLeast<IUser, '_id' | 'username' | 'name' | 'avatarETag'>,
		options: VideoConferenceJoinOptions = {},
	): Promise<string> {
		if (!videoConfProviders.isProviderAvailable(call.providerName)) {
			throw new Error('video-conf-provider-unavailable');
		}

		if (!call.url) {
			call.url = await this.generateNewUrl(call);
			await VideoConferenceModel.setUrlById(call._id, call.url);
		}

		const userData = user && {
			_id: user._id,
			username: user.username as string,
			name: user.name as string,
			avatarETag: user.avatarETag || null,
			ts: new Date(),
		};

		const provider = videoConfProviders.getVideoConfProviderHandler(call.providerName);
		if (provider) {
			this.requireCallUrl(call);

			// TODO: compensate for the call title?
			return provider.customizeUrl(call, userData, options);
		}

		const callData: VideoConfDataExtended = {
			_id: call._id,
			type: call.type,
			rid: call.rid,
			url: call.url,
			createdBy: call.createdBy,
			providerData: {
				...(call.providerData || {}),
				...{ customCallTitle: await this.getCallTitleForUser(call, user?._id) },
			},
			title: await this.getCallTitle(call),
			discussionRid: call.discussionRid,
		};

		return (await this.getProviderManager()).customizeUrl(call.providerName, callData, userData, options);
	}

	private async runNewVideoConferenceEvent(callId: VideoConference['_id']): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId);

		if (!call) {
			throw new Error('video-conf-data-not-found');
		}

		if (!videoConfTypes.isCallManagedByApp(call)) {
			return;
		}

		if (!videoConfProviders.isProviderAvailable(call.providerName)) {
			throw new Error('video-conf-provider-unavailable');
		}

		// Embedded (built-in) providers have no apps-engine app behind them,
		// so the provider-manager dispatch would be a no-op at best and
		// throw at worst. Skip the lifecycle hook for them.
		if (this.isEmbeddedProvider(call.providerName)) {
			return;
		}

		const provider = videoConfProviders.getVideoConfProviderHandler(call.providerName);
		if (provider) {
			return provider.onNewVideoConference(call);
		}

		return (await this.getProviderManager()).onNewVideoConference(call.providerName, call);
	}

	private async runVideoConferenceChangedEvent(callId: VideoConference['_id']): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId);

		if (!call) {
			throw new Error('video-conf-data-not-found');
		}

		if (!videoConfTypes.isCallManagedByApp(call)) {
			return;
		}

		if (!videoConfProviders.isProviderAvailable(call.providerName)) {
			throw new Error('video-conf-provider-unavailable');
		}

		if (this.isEmbeddedProvider(call.providerName)) {
			return;
		}

		const provider = videoConfProviders.getVideoConfProviderHandler(call.providerName);
		if (provider) {
			return;
		}

		return (await this.getProviderManager()).onVideoConferenceChanged(call.providerName, call);
	}

	private async runOnUserJoinEvent(callId: VideoConference['_id'], user?: IVideoConferenceUser): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId);

		if (!call) {
			throw new Error('video-conf-data-not-found');
		}

		if (!videoConfTypes.isCallManagedByApp(call)) {
			return;
		}

		if (!videoConfProviders.isProviderAvailable(call.providerName)) {
			throw new Error('video-conf-provider-unavailable');
		}

		if (this.isEmbeddedProvider(call.providerName)) {
			return;
		}

		const provider = videoConfProviders.getVideoConfProviderHandler(call.providerName);
		if (provider) {
			return provider.onUserJoin(call, user);
		}

		return (await this.getProviderManager()).onUserJoin(call.providerName, call, user);
	}

	private async addUserToCall(
		call: Optional<VideoConference, 'providerData'>,
		{ _id, username, name, avatarETag, ts }: AtLeast<Required<IUser>, '_id' | 'username' | 'name' | 'avatarETag'> & { ts?: Date },
	): Promise<void> {
		// If the call has a discussion, ensure the user is subscribed to it;
		// This is done even if the user has already joined the call before, so they can be added back if they had left the discussion.
		if (call.discussionRid) {
			await this.addUserToDiscussion(call.discussionRid, _id);
		}

		// The whole join-side lifecycle below only exists for embedded providers. A non-embedded call (Jitsi,
		// Meet, ...) has no leave, no heartbeat and no sweep — nothing would ever undo what gets claimed here —
		// so for those a join must do what it always did: record the member, and nothing else.
		const isEmbedded = this.isEmbeddedProvider(call.providerName);

		// A user is in one call at a time, and this is where that becomes true rather than hoped for. A window that
		// dies without reporting its departure — a crash, a killed tab — otherwise leaves its user counted as
		// present forever, which both misreports them and keeps a finished call listed as occupied.
		if (isEmbedded) {
			await this.leaveOtherCalls(call._id, _id);
		}

		// Already in the call — nothing to record. This asks about presence, not about having joined at some
		// point: a member who joined and left is joined-ever but absent, and returning here would leave their
		// `leftAt` in place, reporting them as gone while they are back on the call.
		const member = call.users.find((user) => user._id === _id);
		if (member && isInVideoConference(member)) {
			return;
		}

		// Both writes are idempotent, and both are needed: the first covers someone who wasn't a member yet
		// (it no-ops for an existing member), the second marks them present. Running both also closes the race
		// where two joins land between the read above and the write.
		await VideoConferenceModel.addMemberById(call._id, { _id, username, name, avatarETag, ts });
		if (this.hasProviderPresence(call.providerName)) {
			// Joining is still answering, so the ring stops. Being in the call waits for the provider to say so.
			await VideoConferenceModel.unsetUserRingingById(call._id, _id);
		} else {
			await VideoConferenceModel.setUserJoinedById(call._id, _id, ts);
		}
		this.notifyConferenceUpdate(call._id);
		// And the room, as every other change to the roster does, so the call's message block keeps its count.
		this.notifyVideoConfUpdate(call.rid, call._id);

		// In a call is busy, for as long as it lasts. Embedded only: the claim is released by leaving, by the
		// heartbeat sweep or by the call ending, and a non-embedded call has none of those — the claim would
		// outrank whatever status the user sets by hand, leaving them busy forever. A provider that reports
		// presence claims it from its own report instead, since joining from here does not put anyone in the call.
		if (isEmbedded) {
			await this.claimBusyForCall(_id);
		}

		// When persistent chat is in "thread" mode, auto-follow the call's chat
		// thread so the participant receives thread notifications for messages
		// sent during the call. `follow` uses $addToSet and is idempotent.
		await this.autoFollowCallThread(call, _id);

		if (call.type === 'direct') {
			// Asked of the call rather than of the setting, so an admin toggling the window mid-call cannot decide
			// differently than its creation did.
			const rang = call.status === VideoConferenceStatus.CALLING ? await this.ringCalleeOnCallerArrival(call, _id) : false;

			return this.updateDirectCall(call, _id, { pushed: rang });
		}
	}

	/**
	 * Registers users as members of the conference without touching any room. Membership is what authorizes
	 * joining the call, so this is how someone outside the conference's room gets in — reading the chat is a
	 * separate concern, surfaced in the UI rather than decided here.
	 */
	public async addMembers(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
		usernames: NonNullable<IUser['username']>[],
		{ ring = true, dialOut = false }: { ring?: boolean; dialOut?: boolean } = {},
	): Promise<{ added: IUser['_id'][]; dial: { username: NonNullable<IUser['username']>; number: string }[] }> {
		const call = await VideoConferenceModel.findOneById(callId, { projection: { rid: 1, users: 1, endedAt: 1 } });
		if (!call) {
			throw new Error('invalid-video-conference');
		}

		// A finished call is not something to add people to — and certainly not something to ring them into.
		// Same answer `ringMember` gives: nobody was added.
		if (call.endedAt) {
			return { added: [], dial: [] };
		}

		const users = await Users.find<
			Required<Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'>> & Pick<IUser, 'sipExtension' | 'mediaCallDevice'>
		>(
			{ username: { $in: usernames } },
			{ projection: { username: 1, name: 1, avatarETag: 1, sipExtension: 1, mediaCallDevice: 1 } },
		).toArray();

		const added: IUser['_id'][] = [];
		const dial: { username: NonNullable<IUser['username']>; number: string }[] = [];
		const ts = new Date();

		for (const { sipExtension, mediaCallDevice, ...user } of users) {
			// Already associated with the call — leave their entry (and any `joinedAt`) untouched.
			if (call.users.some(({ _id }) => _id === user._id)) {
				continue;
			}

			// Someone who takes calls on a device is not listening to Rocket.Chat: they join from the device, dialled
			// by the adder the way a typed number is, and are in the call as that number rather than as a member.
			// Only an adder who can dial out gets to do that; for anyone else they are added and rung like
			// everybody, rather than left with no way in.
			if (dialOut && mediaCallDevice && sipExtension) {
				dial.push({ username: user.username, number: sipExtension });
				continue;
			}

			await VideoConferenceModel.addMemberById(callId, { ...user, ts });
			added.push(user._id);
		}

		if (added.length) {
			this.notifyVideoConfUpdate(call.rid, callId);
			this.notifyConferenceUpdate(callId);
		}

		// The list being rung is just the people added, and the endpoint caps a single add at the ringing limit —
		// so unlike starting a call in a large room, an add can always ring. Whether it does is the adder's to
		// say: someone added to carry on later is not someone to interrupt now.
		if (ring && shouldRingRecipients(added.length)) {
			await this.ringUsers(callId, call.rid, uid, added);
		}

		return { added, dial };
	}

	/**
	 * Records that a user dismissed the call instead of joining.
	 *
	 * Never ends the conference, and never stops them joining later. A member rung without an entry gets one,
	 * so there is somewhere to record it.
	 */
	public async declineCall(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId, { projection: { rid: 1, users: 1 } });
		if (!call) {
			throw new Error('invalid-video-conference');
		}

		if (!call.users.some(({ _id }) => _id === uid) && !(await this.addAbsentMember(callId, uid))) {
			throw new Error('invalid-user');
		}

		await VideoConferenceModel.setUserDeclinedById(callId, uid);
		this.notifyVideoConfUpdate(call.rid, callId);
		this.notifyConferenceUpdate(callId);
	}

	/**
	 * Rings one member who is not in the call, again. Says whether the ring went out.
	 *
	 * Never someone already in the call, and never someone whose phone is ringing now — there is nothing more
	 * to ask of either. A member who left is rung, which is what calling them back means.
	 */
	public async ringMember(uid: IUser['_id'], callId: VideoConference['_id'], memberId: IUser['_id']): Promise<boolean> {
		const call = await VideoConferenceModel.findOneById(callId, { projection: { rid: 1, users: 1, endedAt: 1 } });
		if (!call) {
			throw new Error('invalid-video-conference');
		}

		if (call.endedAt) {
			return false;
		}

		const member = call.users.find(({ _id }) => _id === memberId);
		if (memberId === uid || !member || !canRingConferenceMember(member)) {
			return false;
		}

		await this.ringUsers(callId, call.rid, uid, [memberId]);

		return true;
	}

	/**
	 * Associates a user with the call without marking them present. Says whether the user was found.
	 *
	 * A person has to exist on the call before an answer, a decline or a history row can be recorded for them.
	 */
	private async addAbsentMember(callId: VideoConference['_id'], uid: IUser['_id']): Promise<boolean> {
		const user = await Users.findOneById<Required<Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'>>>(uid, {
			projection: { username: 1, name: 1, avatarETag: 1 },
		});
		if (!user) {
			return false;
		}

		await VideoConferenceModel.addMemberById(callId, user);
		return true;
	}

	private async leaveOtherCalls(callId: VideoConference['_id'], uid: IUser['_id']): Promise<void> {
		// The status predicate names the statuses the partial index is filtered on, which is what makes it
		// eligible. `endedAt` stays because that, not the index filter, is the liveness rule.
		const others = await VideoConferenceModel.find(
			{
				_id: { $ne: callId },
				status: { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] },
				endedAt: { $exists: false },
				users: { $elemMatch: { _id: uid, joined: { $ne: false }, leftAt: { $exists: false } } },
			},
			{ projection: { _id: 1 } },
		).toArray();

		// One at a time in practice, so the cost is a read that usually finds nothing.
		await Promise.all(others.map(({ _id }) => this.leaveCall(uid, _id)));
	}

	/**
	 * The calls running right now that this user may join.
	 *
	 * Room membership rather than room access, so a call in a public channel they never joined stays out of
	 * their sidebar. Calls nobody is in are left out.
	 */
	public async listJoinableCalls(uid: IUser['_id']): Promise<JoinableVideoConference[]> {
		// The status predicate matches the partial index's filter so the scan can be served by it; `endedAt` is
		// still the liveness rule itself.
		const running = await VideoConferenceModel.find(
			{ status: { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] }, endedAt: { $exists: false } },
			// `createdBy` is here because naming a direct call needs it — a call is named after a person, and for a
			// member with no subscription that person is whoever started it.
			{ projection: { rid: 1, discussionRid: 1, users: 1, title: 1, type: 1, createdAt: 1, createdBy: 1 }, sort: { createdAt: -1 } },
		).toArray();

		const occupied = running.filter(({ users }) => users.some(isInVideoConference));

		// One query for every room in play. It decides both halves of the answer: whether the user is in the room,
		// and — for a direct message, which has no name of its own — what to call it, since a DM is named after the
		// other person and that name lives on each side's own subscription.
		const rids = [...new Set(occupied.flatMap(({ rid, discussionRid }) => [rid, discussionRid].filter((id): id is string => !!id)))];
		const subscriptions = new Map(
			rids.length
				? (await Subscriptions.findByUserIdAndRoomIds(uid, rids, { projection: { rid: 1, name: 1, fname: 1, t: 1 } }).toArray()).map(
						(sub) => [sub.rid, sub],
					)
				: [],
		);

		const joinable = occupied.filter((call) => {
			if (call.users.some(({ _id }) => _id === uid)) {
				return true;
			}

			return subscriptions.has(call.rid) || (!!call.discussionRid && subscriptions.has(call.discussionRid));
		});

		return Promise.all(
			joinable.map(async (call) => {
				const member = call.users.find(({ _id }) => _id === uid);
				const present = call.users.filter(isInVideoConference);
				const subscription = subscriptions.get(call.discussionRid || call.rid) ?? subscriptions.get(call.rid);

				return {
					callId: call._id,
					// The room is the last resort, and only for a call named after a room in the first place — a
					// direct call is named after a person, including for a member who has no subscription to read
					// one from. `getRoomName` ends at the raw room id, which is nobody's idea of a name.
					name:
						conferenceNameFor(call, uid, subscription?.fname || subscription?.name, subscription?.t) || (await this.getRoomName(call.rid)),
					createdAt: call.createdAt,
					usersCount: present.length,
					// A few of them travel with the call so the list can show faces. Capped here rather than at the
					// reader, because a call in a busy channel would otherwise send a roster to draw three avatars.
					participants: present.slice(0, CALL_FACES_SHOWN).map(({ _id, username, name }) => ({ _id, username, name })),
					joined: !!member && isInVideoConference(member),
					declined: !!member?.declined,
					// Whether that ring is still live is the reader's to decide, so the moment is what travels.
					...(member?.ringingAt && { ringingAt: member.ringingAt }),
				};
			}),
		);
	}

	/**
	 * Rings a set of members: the in-product ring, the desktop notification, and the record of when it happened.
	 *
	 * That record is what lets a client tell a phone ringing now from one rung and ignored.
	 */
	private async ringUsers(callId: VideoConference['_id'], rid: IRoom['_id'], uid: IUser['_id'], memberIds: IUser['_id'][]): Promise<void> {
		memberIds.forEach((memberId) => this.notifyUser(memberId, 'ring-member', { callId, rid, uid }));
		await VideoConferenceModel.setUsersRingingById(callId, memberIds);
		this.notifyConferenceUpdate(callId);
		this.notifyVideoConfUpdate(rid, callId);

		// The ring only reaches a client that is on screen, and it is one-shot. A desktop notification is what
		// reaches someone who isn't looking at the app.
		await this.notifyUsersAddedToConference(uid, memberIds, callId, rid);
	}

	/**
	 * Rings the other side of a direct call when its caller arrives in it. Says whether it rang.
	 *
	 * Creating a call is not asking anyone to answer it — the caller is still on the preflight screen. Only
	 * members never rung before, so a rejoin rings nobody again.
	 */
	private async ringCalleeOnCallerArrival(call: IDirectVideoConference, uid: IUser['_id']): Promise<boolean> {
		if (call.createdBy._id !== uid) {
			return false;
		}

		const absent = call.users.filter((user) => user._id !== uid && isUnaskedConferenceMember(user));
		if (!absent.length) {
			return false;
		}

		await this.ringUsers(
			call._id,
			call.rid,
			uid,
			absent.map(({ _id }) => _id),
		);

		// The in-product ring only reaches a client that is on screen; a direct call is also worth a push.
		await Promise.all(absent.map(({ _id }) => this.sendPushNotification(call, _id)));

		return true;
	}

	/**
	 * Records that a member left, and ends the conference once nobody is left in it.
	 *
	 * Leaving is neither declining nor un-joining: the member keeps their history entry and can rejoin. The
	 * ending waits out a grace period, because `pagehide` cannot tell a reload from a close.
	 */
	public async leaveCall(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId, {
			projection: { rid: 1, users: 1, endedAt: 1, providerName: 1, createdBy: 1 },
		});
		if (!call || call.endedAt) {
			return;
		}

		// Leaving is reported more than once by design, so re-stamping would move a departure that already
		// happened and announce a roster change that did not.
		const member = call.users.find(({ _id }) => _id === uid);
		if (!member || member.leftAt) {
			return;
		}

		// The provider reports the departure itself, from the connection that actually ended: a window closing
		// says nothing about the member's other windows and devices. Only the leaver's own popups are ours to close.
		if (this.hasProviderPresence(call.providerName)) {
			if (this.runsInOurCallWindow(call.providerName)) {
				this.notifyUser(uid, 'end', { callId: call._id, rid: call.rid, uid: call.createdBy._id });
			}
			return;
		}

		const leftAt = new Date();
		await VideoConferenceModel.setUserLeftById(callId, uid, leftAt);
		this.notifyVideoConfUpdate(call.rid, callId);
		this.notifyConferenceUpdate(callId);

		// The leaver's own devices only: a room-wide 'end' would dismiss everyone else's popup mid-call.
		if (this.runsInOurCallWindow(call.providerName)) {
			this.notifyUser(uid, 'end', { callId: call._id, rid: call.rid, uid: call.createdBy._id });
		}

		if (this.isEmbeddedProvider(call.providerName)) {
			// Out of the call, so back to whatever status they had before it. Only embedded joins claim busy,
			// so only they have a claim to end.
			await this.releaseBusyForCall(uid);
		}

		// Decide on the state we just wrote rather than the one we read, so the member who is leaving is counted
		// as gone. Reading again would be a second round trip for the same answer.
		const remaining = call.users.map((member) => (member._id === uid ? { ...member, leftAt } : member));
		if (remaining.some(isInVideoConference)) {
			return;
		}

		setTimeout(() => {
			void this.endCallIfEmpty(callId).catch((err) => logger.error({ msg: 'Failed to end an empty conference', callId, err }));
		}, EMPTY_CALL_GRACE_MS);
	}

	/**
	 * Marks the user busy for the duration of the call, without discarding the status they chose.
	 *
	 * A claim rather than a status: the one it displaces is stashed and handed back when the claim ends. Keyed
	 * by id so it nests with a voice call's own claim. Never allowed to fail a join.
	 */
	private async claimBusyForCall(uid: IUser['_id']): Promise<void> {
		try {
			const user = await Users.findOneById(uid, { projection: { language: 1 } });
			const lng = user?.language || settings.get<string>('Language') || 'en';

			await Presence.setActiveState(uid, {
				statusDefault: UserStatus.BUSY,
				statusText: i18n.t('Presence_status_on_a_call', { lng }),
				statusSource: 'internal',
				statusId: this.name,
			});
		} catch (err) {
			logger.warn({ msg: 'Failed to mark a user busy for a call', uid, err });
		}
	}

	/** A no-op if something with a stronger claim has taken over since. */
	private async releaseBusyForCall(uid: IUser['_id']): Promise<void> {
		try {
			await Presence.endActiveState(uid, this.name);
		} catch (err) {
			logger.warn({ msg: 'Failed to restore a user status after a call', uid, err });
		}
	}

	/**
	 * Records a connection the provider reported a member making, or its end, so every window can pair the
	 * member with each of their connections by id rather than by the name the provider shows.
	 *
	 * For a provider that reports presence, this is also what puts the member in the call and takes them out —
	 * and so what marks them busy and gives their status back: in while any of their connections is up, out once
	 * the last one ends. An end can be the first the server hears of a connection, so it records the connection
	 * as well.
	 *
	 * The last member leaving does not end the call: guests and phones the conference has no member for can
	 * still be in it. The provider reports the call ending as well, and that is what ends it.
	 */
	public async recordProviderParticipant(
		callId: VideoConference['_id'],
		uid: IUser['_id'],
		participant: IVideoConferenceProviderParticipant,
	): Promise<void> {
		await VideoConferenceModel.addUserProviderParticipantById(callId, uid, participant);
		if (participant.leftAt) {
			await VideoConferenceModel.setUserProviderParticipantLeftById(callId, uid, participant.id, participant.leftAt);
		}

		this.notifyConferenceUpdate(callId);

		const call = await VideoConferenceModel.findOneById(callId, { projection: { rid: 1, providerName: 1 } });
		if (!call || !this.hasProviderPresence(call.providerName)) {
			return;
		}

		// Each write only happens if the member's connections, as they stand when it lands, call for it. Asking
		// whether it happened, rather than reading the member first, keeps two events for one member from racing.
		const changed = participant.leftAt
			? await VideoConferenceModel.setUserLeftIfDisconnectedById(callId, uid, participant.leftAt, participant.connectedAt)
			: await VideoConferenceModel.setUserJoinedIfConnectedById(callId, uid, participant.connectedAt);
		if (!changed) {
			return;
		}

		await (participant.leftAt ? this.releaseBusyForCall(uid) : this.claimBusyForCall(uid));
		this.notifyConferenceUpdate(callId);
		this.notifyVideoConfUpdate(call.rid, callId);
	}

	/**
	 * Records whether one of a member's connections is in the provider's lobby, so every window can tell when
	 * somebody starts or stops waiting for a host.
	 *
	 * Says nothing about presence: a member waiting to be let in is already in the call as far as the roster and
	 * their status are concerned.
	 */
	public async setProviderParticipantWaiting(
		callId: VideoConference['_id'],
		uid: IUser['_id'],
		participantId: string,
		waiting: boolean,
	): Promise<void> {
		if (await VideoConferenceModel.setUserProviderParticipantWaitingById(callId, uid, participantId, waiting)) {
			this.notifyConferenceUpdate(callId);
		}
	}

	/**
	 * Records a connection the provider reported that belongs to no member, or its end, so every window can tell
	 * when somebody it has no member for arrives, leaves, or stops waiting for a host.
	 *
	 * Nobody's presence follows from it: there is no member to put in the call. An end can be the first the server
	 * hears of a connection, so it records the connection as well.
	 */
	public async recordExternalParticipant(callId: VideoConference['_id'], participant: IVideoConferenceProviderParticipant): Promise<void> {
		const added = await VideoConferenceModel.addExternalParticipantById(callId, participant);
		const left = participant.leftAt
			? await VideoConferenceModel.setExternalParticipantLeftById(callId, participant.id, participant.leftAt)
			: false;

		if (added || left) {
			this.notifyConferenceUpdate(callId);
		}
	}

	/** The same as {@link setProviderParticipantWaiting}, for a connection that belongs to no member. */
	public async setExternalParticipantWaiting(callId: VideoConference['_id'], participantId: string, waiting: boolean): Promise<void> {
		if (await VideoConferenceModel.setExternalParticipantWaitingById(callId, participantId, waiting)) {
			this.notifyConferenceUpdate(callId);
		}
	}

	/**
	 * Renews a member's presence lease — their call window saying it is still in the call.
	 *
	 * A renewal also revives a departure that was inferred rather than reported, undoing what the sweep did to
	 * their busy claim and to the roster. An ordinary renewal writes nothing anyone can see.
	 */
	public async renewPresence(uid: IUser['_id'], callId: VideoConference['_id']): Promise<void> {
		// Revival is decided in the same atomic step as the write. A separate read would race a reported leave,
		// and could call a heartbeat against an ended call a revival — re-claiming busy with no release left.
		const renewal = await VideoConferenceModel.renewUserPresenceById(callId, uid, new Date(), INFERRED_LEAVE_REASONS);

		// Nothing matched (the call ended, the member is unknown, or they reported leaving) or nothing was
		// revived: nothing to undo, so no side effects at all.
		if (!renewal?.revived) {
			return;
		}

		if (this.isEmbeddedProvider(renewal.providerName)) {
			await this.claimBusyForCall(uid);
		}
		this.notifyConferenceUpdate(callId);
		this.notifyVideoConfUpdate(renewal.rid, callId);
	}

	/**
	 * Marks everyone whose presence lease has run out as having left, and ends the calls that empties.
	 *
	 * Callers must check `isPresenceSweepDue` first: right after a restart every lease reads as expired whether
	 * or not anyone actually left.
	 */
	public async expirePresenceLeases(now = new Date()): Promise<void> {
		for await (const call of VideoConferenceModel.findActiveWithMembers()) {
			try {
				// The provider's capability, deliberately, and not `runsInOurCallWindow`: the setting says what a
				// call opened *now* would do, and the sweep meets calls opened before it — one created while the
				// window was off never heartbeats, so reading the setting here would end a call still running in
				// Jitsi three minutes after an admin toggled it. See [the feature
				// doc](../../../../../docs/features/video-conference-persistent-chat/README.md#knowing-who-is-still-in-the-call).
				if (!videoConfProviders.getProviderCapabilities(call.providerName)?.embedded) {
					continue;
				}

				const expired = expiredPresenceLeases(call.users, now);
				if (!expired.length) {
					continue;
				}

				for (const { uid, leftAt } of expired) {
					logger.info({ msg: 'Presence lease expired', callId: call._id, uid, leftAt });
					await VideoConferenceModel.setUserLeftById(call._id, uid, leftAt, 'timeout');
					// Whoever stopped renewing is not in a call any more, whatever their client failed to say — and a
					// status left on busy by a crashed tab is exactly the kind of thing nobody thinks to fix by hand.
					await this.releaseBusyForCall(uid);
				}

				this.notifyVideoConfUpdate(call.rid, call._id);
				this.notifyConferenceUpdate(call._id);

				// No second grace period: the lease *was* the grace period, and it is far longer than the one a
				// reported departure gets. Anyone who came back renewed it and is not in `expired` at all.
				const remaining = call.users.filter(({ _id }) => !expired.some((lease) => lease.uid === _id));
				if (!remaining.some(isInVideoConference)) {
					await this.endCall(call._id);
				}
			} catch (err) {
				// One malformed call must not stop the sweep for every other call.
				logger.error({ msg: 'Failed to expire presence leases for a conference', callId: call._id, err });
			}
		}
	}

	/** A rejoin inside the grace period is what cancels the ending. */
	private async endCallIfEmpty(callId: VideoConference['_id']): Promise<void> {
		const call = await VideoConferenceModel.findOneById(callId, { projection: { users: 1, endedAt: 1 } });
		if (!call || call.endedAt || call.users.some(isInVideoConference)) {
			return;
		}

		await this.endCall(callId);
	}

	/**
	 * Where the conference's chat lives, which members cannot read it, and what remedy is available.
	 *
	 * Conference membership grants no room access, so surfacing the members without it is the point.
	 */
	public async getChatAccess(uid: IUser['_id'], callId: VideoConference['_id']): Promise<VideoConferenceChatAccess> {
		return (await this.resolveChatAccess(uid, callId)).access;
	}

	/**
	 * `getChatAccess`, plus the usernames of the members it decided about.
	 *
	 * The public shape carries ids, which is what a client matches against; a room invite needs usernames.
	 */
	private async resolveChatAccess(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
	): Promise<{ access: VideoConferenceChatAccess; usernamesWithoutAccess: NonNullable<IUser['username']>[] }> {
		const call = await VideoConferenceModel.findOneById(callId, { projection: { rid: 1, discussionRid: 1, users: 1 } });
		if (!call) {
			throw new Error('invalid-video-conference');
		}

		const rid = call.discussionRid || call.rid;
		const room = await Rooms.findOneById(rid);
		if (!room) {
			throw new Error('invalid-room');
		}

		const membersWithoutAccess = await this.getMembersWithoutRoomAccess(
			room,
			call.users.map(({ _id }) => _id),
		);
		const withoutAccess = new Set(membersWithoutAccess);

		return {
			access: {
				rid,
				name: room.fname || room.name || '',
				type: room.t,
				membersWithoutAccess,
				// Ask the room whether it can take new members rather than testing for a DM: the room type owns that
				// rule, and it accounts for cases a `t === 'd'` check would miss, like a federated DM that *can* grow.
				canInvite: await roomCoordinator.getRoomDirectives(room.t).allowMemberAction(room, RoomMemberActions.INVITE, uid),
			},
			usernamesWithoutAccess: call.users
				.filter(({ _id }) => withoutAccess.has(_id))
				.map(({ username }) => username)
				.filter((username): username is string => !!username),
		};
	}

	/**
	 * The members who cannot read the given room.
	 *
	 * Rooms whose access can come from outside their own subscriptions — team-owned, discussions, ABAC — are
	 * asked once per member. Everything else reduces to a single `Subscriptions` read.
	 */
	private async getMembersWithoutRoomAccess(
		room: Pick<IRoom, '_id' | 't' | 'teamId' | 'prid' | 'abacAttributes'>,
		memberIds: IUser['_id'][],
	): Promise<IUser['_id'][]> {
		if (!memberIds.length) {
			return [];
		}

		if ((room.t === 'c' && room.teamId) || room.prid || room.abacAttributes?.length) {
			const access = await Promise.all(memberIds.map(async (_id) => ({ _id, allowed: await canAccessRoomIdAsync(room._id, _id) })));
			return access.filter(({ allowed }) => !allowed).map(({ _id }) => _id);
		}

		const subscriptions = await Subscriptions.findByRoomIdAndUserIds(room._id, memberIds, {
			projection: { 'u._id': 1, 'status': 1 },
		}).toArray();
		const statusByMember = new Map(subscriptions.map(({ u, status }) => [u._id, status]));

		if (room.t === 'c') {
			return memberIds.filter((_id) => statusByMember.get(_id) === 'BANNED');
		}

		// A subscription with a `status` (invited, banned) doesn't count as one: only an existing, plain
		// subscription does, the same as `canAccessRoomIdAsync` would find for a private room.
		return memberIds.filter((_id) => !statusByMember.has(_id) || statusByMember.get(_id) !== undefined);
	}

	/**
	 * Names a running group conference.
	 *
	 * Only the creator may: a title anyone in the call could rewrite is one nobody can rely on. A direct call is
	 * named after the other person, so there is nothing to set.
	 */
	public async renameCall(uid: IUser['_id'], callId: VideoConference['_id'], title: string): Promise<void> {
		const call = await VideoConferenceModel.findOneById<VideoConference>(callId, {
			projection: { type: 1, rid: 1, createdBy: 1, endedAt: 1 },
		});
		if (!call || call.endedAt || !isGroupVideoConference(call)) {
			throw new Error('error-invalid-video-conf');
		}

		if (call.createdBy._id !== uid) {
			throw new Error('error-not-allowed');
		}

		const name = title.trim();
		if (!name) {
			throw new Error('error-invalid-name');
		}

		await VideoConferenceModel.setTitleById(callId, name);
		// Both streams: the room's message block shows the name, and so does the call window, which watches the
		// conference rather than the room it started in.
		this.notifyConferenceUpdate(callId);
		this.notifyVideoConfUpdate(call.rid, callId);
	}

	/**
	 * Gives the members who cannot read the chat access to it. Returns the room the chat now lives in.
	 *
	 * Both remedies give something away, so the caller names one and nothing here infers it.
	 */
	public async shareChatWithMembers(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
		mode: VideoConferenceChatAccessMode,
		users?: NonNullable<IUser['username']>[],
	): Promise<IRoom['_id']> {
		const {
			access: { rid, membersWithoutAccess, canInvite },
			usernamesWithoutAccess,
		} = await this.resolveChatAccess(uid, callId);

		// Named outright, these are people being brought into the conversation rather than members who cannot
		// read it — so there is nothing to work out, and no reason to stop when everyone can already read it.
		if (!users && !membersWithoutAccess.length) {
			return rid;
		}

		const usernames = users ?? usernamesWithoutAccess;

		const resolved = resolveChatAccessMode({ mode, canInvite });
		if (!resolved) {
			throw new Error('error-not-allowed');
		}

		if (resolved === 'discussion') {
			// The same rules regular discussion creation enforces: this path calls `createRoom` directly, so
			// nothing downstream would ask. A refusal, not a fallback to inviting — see `resolveChatAccessMode`.
			if (
				!settings.get<boolean>('Discussion_enabled') ||
				!(await hasAtLeastOnePermissionAsync(uid, ['start-discussion', 'start-discussion-other-user'], rid))
			) {
				throw new Error('error-not-allowed');
			}

			// Moving the chat to a discussion announces the conference itself changed, which is what makes every
			// participant's panel follow the chat to its new room.
			return this.createConferenceDiscussionWithParticipants(uid, callId, usernames);
		}

		const invitedRid = await this.addUsersToConferenceRoom(uid, callId, usernames);

		// Inviting leaves the conference record untouched — only who can read the chat changed — so nothing else
		// tells the participants to look again. Without this their notice stays up until a reload.
		this.notifyConferenceUpdate(callId);

		return invitedRid;
	}

	private async addAnonymousUser(call: Optional<IGroupVideoConference, 'providerData'>): Promise<void> {
		await VideoConferenceModel.increaseAnonymousCount(call._id);
	}

	private async updateDirectCall(call: IDirectVideoConference, newUserId: IUser['_id'], { pushed = false } = {}): Promise<void> {
		// If it's an user that hasn't joined yet — a member who was added but never joined still counts as not
		// having joined, so the ring must keep going for them.
		if (call.ringing && !call.users.some(({ _id, joined }) => _id === newUserId && hasJoinedVideoConference({ joined }))) {
			this.notifyUser(call.createdBy._id, 'join', { rid: call.rid, uid: newUserId, callId: call._id });
			if (newUserId !== call.createdBy._id) {
				this.notifyUser(newUserId, 'join', { rid: call.rid, uid: newUserId, callId: call._id });
				// If the callee joined the direct call, then we stopped ringing
				await VideoConferenceModel.setRingingById(call._id, false);
			}
		}

		if (call.status !== VideoConferenceStatus.CALLING) {
			return;
		}

		await VideoConferenceModel.setStatusById(call._id, VideoConferenceStatus.STARTED);
		this.notifyVideoConfUpdate(call.rid, call._id);

		await this.runVideoConferenceChangedEvent(call._id);

		// Unless the callee's phone has just been pushed by the ring on the caller's arrival: this is that same
		// arrival, so the bulk push would be the second notification about one call in as many moments.
		if (!pushed) {
			await this.sendAllPushNotifications(call._id);
		}
	}

	private isPersistentChatEnabled(): boolean {
		// Persistent chat discussions are always created unencrypted, so persistent chat is treated as disabled
		// while the workspace enforces encryption on private rooms.
		const encryptionEnforced = settings.get<boolean>('E2E_Enable') && settings.get<boolean>('E2E_Force_Encryption_For_Private_Rooms');

		return settings.get<boolean>('VideoConf_Enable_Persistent_Chat') && settings.get<boolean>('Discussion_enabled') && !encryptionEnforced;
	}

	/**
	 * Where a call's persistent chat lives.
	 *
	 * Only the call window gives a mode other than `main_room` anything to mean — a thread off the call message
	 * is what its chat panel is built around — so with the window off this answers `main_room` whatever the
	 * setting was left at.
	 */
	private getPersistentChatMode(): 'thread' | 'main_room' {
		if (!settings.get<boolean>('VideoConf_Conference_Window_Enabled')) {
			return 'main_room';
		}

		return (settings.get<string>('VideoConf_Persistent_Chat_Mode') as 'thread' | 'main_room') || 'thread';
	}

	/**
	 * Whether this call's chat is a thread hanging off the call's own message in the room.
	 *
	 * Deliberately not a provider question: the chat panel is ours whoever runs the media, and an iframed
	 * provider renders inside our own page. `maybeCreateDiscussion` does still ask the provider.
	 */
	private chatLivesInAThread(): boolean {
		return this.isPersistentChatEnabled() && this.getPersistentChatMode() === 'thread';
	}

	/** Idempotent: `follow` uses `$addToSet`. */
	private async autoFollowCallThread(call: Optional<VideoConference, 'providerData'>, uid: IUser['_id']): Promise<void> {
		if (!this.chatLivesInAThread()) {
			return;
		}

		if (!call.messages.started) {
			return;
		}

		await follow({ tmid: call.messages.started, uid });
	}

	/** Only once the thread's parent message exists, for everyone who joined before it did. */
	private async autoFollowCallThreadForAllParticipants(call: VideoConference): Promise<void> {
		if (!this.chatLivesInAThread()) {
			return;
		}

		if (!call.messages.started || !call.users.length) {
			return;
		}

		await Promise.all(call.users.map(({ _id }) => follow({ tmid: call.messages.started!, uid: _id })));
	}

	private async maybeCreateDiscussion(callId: VideoConference['_id'], createdBy?: IUser): Promise<void> {
		if (!this.isPersistentChatEnabled() || this.getPersistentChatMode() !== 'main_room' || !settings.get<boolean>('Discussion_enabled')) {
			return;
		}

		const call = await VideoConferenceModel.findOneById(callId, {
			projection: { rid: 1, createdBy: 1, discussionRid: 1, providerName: 1, users: 1 },
		});
		if (!call) {
			throw new Error('invalid-video-conference');
		}

		// If there's already a discussion assigned to it, do not create a new one
		if (call.discussionRid) {
			return;
		}

		// If the call provider does not explicitly support persistent chat, do not create discussions
		if (!this.supportsPersistentChat(call.providerName)) {
			return;
		}

		await this.createDiscussionForConference(call, this.getConferenceParticipantUsernames(call), createdBy);
	}

	/** Everyone the call is between so far: whoever started it, then its members in the order they came. */
	private getConferenceParticipantUsernames(
		call: Pick<VideoConference, 'createdBy'> & { users?: Pick<IVideoConferenceUser, 'username'>[] },
	): NonNullable<IUser['username']>[] {
		return [call.createdBy.username, ...(call.users || []).map(({ username }) => username)].filter((username): username is string =>
			Boolean(username),
		);
	}

	/**
	 * What to call a discussion holding a call's chat: the room it hangs from and the people it is between.
	 *
	 * A DM is named by its people alone, since that is all a DM's name ever is. The workspace's configured name is
	 * only the answer when neither a room nor a person can be told.
	 */
	private async getDiscussionDisplayName(
		parent: Pick<IRoom, 't' | 'name' | 'fname' | 'usernames'>,
		usernames: NonNullable<IUser['username']>[],
	): Promise<string> {
		const isDM = parent.t === 'd';
		const roomName = isDM ? '' : parent.fname || parent.name || '';

		const people = [...new Set([...(isDM ? parent.usernames || [] : []), ...usernames])].filter(Boolean);
		const users = people.length
			? await Users.findByUsernames<Pick<IUser, 'name' | 'username'>>(people, { projection: { name: 1, username: 1 } }).toArray()
			: [];
		const useRealName = settings.get<boolean>('UI_Use_Real_Name');
		const names = people.map((username) => {
			const user = users.find((candidate) => candidate.username === username);
			return (user && getUserDisplayName(user.name, user.username, useRealName)) || username;
		});

		const shown = names.slice(0, DISCUSSION_NAME_PEOPLE_SHOWN).join(', ');
		const peopleLabel = names.length > DISCUSSION_NAME_PEOPLE_SHOWN ? `${shown} +${names.length - DISCUSSION_NAME_PEOPLE_SHOWN}` : shown;

		if (roomName && peopleLabel) {
			return `${roomName}: ${peopleLabel}`;
		}

		return roomName || peopleLabel || this.getConfiguredDiscussionName();
	}

	private getConfiguredDiscussionName(): string {
		const name = settings.get<string>('VideoConf_Persistent_Chat_Discussion_Name') || i18n.t('[date] Video Call Chat');
		const date = new Date().toISOString().substring(0, 10);

		return name.includes('[date]') ? name.replace('[date]', date) : `${date} ${name}`;
	}

	/** Who is in a room: a DM lists them on the room itself, everything else has to be read from subscriptions. */
	private async getUsernamesFromRoom(room: Pick<IRoom, '_id' | 't' | 'usernames'>): Promise<NonNullable<IUser['username']>[]> {
		if (room.t === 'd') {
			return room.usernames || [];
		}

		return (await Subscriptions.findByRoomIdWhenUsernameExists(room._id, { projection: { 'u.username': 1 } }).toArray())
			.map((subscription) => subscription.u.username)
			.filter((username): username is string => !!username);
	}

	/**
	 * Moves the conference's chat to a discussion off its room, so it continues without exposing the parent
	 * room's history to the people being added.
	 */
	private async createConferenceDiscussionWithParticipants(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
		usernames: NonNullable<IUser['username']>[],
	): Promise<IRoom['_id']> {
		const [call, user] = await Promise.all([
			VideoConferenceModel.findOneById(callId, { projection: { rid: 1, discussionRid: 1, createdBy: 1, users: 1 } }),
			Users.findOneById(uid),
		]);
		if (!call) {
			throw new Error('invalid-video-conference');
		}
		if (!user) {
			throw new Error('invalid-user');
		}

		// Build from the room the chat is *currently* in, not the room the call started in — otherwise a second
		// discussion would be derived from the original room and silently drop everyone added since the first
		// one. One read also covers the walk up to the top-level room: `prid` is only set for a discussion.
		const baseRoom = await Rooms.findOneById<Pick<IRoom, '_id' | 't' | 'name' | 'fname' | 'usernames' | 'prid' | 'teamId'>>(
			call.discussionRid || call.rid,
			{ projection: { t: 1, name: 1, fname: 1, usernames: 1, prid: 1, teamId: 1 } },
		);
		if (!baseRoom) {
			throw new Error('invalid-room');
		}

		const parent = baseRoom.prid ? await this.getRoomForDiscussion(baseRoom.prid) : baseRoom;
		const type = await roomCoordinator.getRoomDirectives(parent.t).getDiscussionType(parent);
		if (!type) {
			throw new Error('error-invalid-discussion-type');
		}

		// Not the conference's `users`: that holds only people who joined the call, which is not the room's
		// membership.
		const existingMembers = await this.getUsernamesFromRoom(baseRoom);

		// When the chat has moved before, the room it started in is read as well. Somebody who joined that room
		// since the first fork is part of the conversation and would otherwise be left behind by the second.
		const originalRoom =
			baseRoom._id === call.rid
				? null
				: await Rooms.findOneById<Pick<IRoom, '_id' | 't' | 'usernames'>>(call.rid, { projection: { t: 1, usernames: 1 } });
		const originalMembers = originalRoom ? await this.getUsernamesFromRoom(originalRoom) : [];

		const members = [...new Set([...originalMembers, ...existingMembers, ...usernames])].filter(Boolean);

		const name = await this.getDiscussionDisplayName(parent, [...this.getConferenceParticipantUsernames(call), ...usernames]);

		const discussion = await createRoom(
			type,
			Random.id(),
			user,
			members,
			false,
			false,
			{
				fname: name,
				prid: parent._id,
				encrypted: false,
			},
			{
				creator: user._id,
			},
		);

		// Leave a "discussion created" pointer in the parent room so its members can follow along.
		await Message.saveSystemMessage('discussion-created', parent._id, name, user, { drid: discussion._id });

		// The conference's `rid` always stays the original room; the chat to display is driven by
		// `discussionRid`. This sets it and announces the change so participants follow along.
		await this.assignDiscussionToConference(callId, discussion._id);

		// Let the newly invited users know with a desktop notification; clicking it opens the discussion.
		await this.notifyUsersInvitedToConference(user, usernames, callId, discussion);

		return discussion._id;
	}

	// Adds the users to the conference's active room, so they get its history — the counterpart to
	// `createConferenceDiscussionWithParticipants`.
	private async addUsersToConferenceRoom(
		uid: IUser['_id'],
		callId: VideoConference['_id'],
		usernames: NonNullable<IUser['username']>[],
	): Promise<IRoom['_id']> {
		const [call, user] = await Promise.all([
			VideoConferenceModel.findOneById(callId, { projection: { rid: 1, discussionRid: 1 } }),
			Users.findOneById(uid),
		]);
		if (!call) {
			throw new Error('invalid-video-conference');
		}
		if (!user) {
			throw new Error('invalid-user');
		}

		// The active conference room is the discussion when one was created, otherwise the original room.
		const rid = call.discussionRid || call.rid;

		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 't' | 'name' | 'fname'>>(rid, {
			projection: { t: 1, name: 1, fname: 1 },
		});
		if (!room) {
			throw new Error('invalid-room');
		}

		await addUsersToRoomMethod(uid, { rid, users: usernames }, user);

		// Let the added users know with a desktop notification; clicking it opens the room.
		await this.notifyUsersInvitedToConference(user, usernames, callId, room);

		return rid;
	}

	/**
	 * Tells people about a conference through the desktop, for when the in-product ring cannot reach them.
	 *
	 * Carries a room only when the recipient can open one: membership of the call grants no room access, and a
	 * notification that navigates nowhere is worse than one that does not try.
	 */
	private async notifyUsersAboutConference({
		recipients,
		sender,
		callId,
		rid,
		title,
		room,
	}: {
		recipients: Pick<IUser, '_id' | 'language'>[];
		sender: AtLeast<IUser, '_id' | 'username' | 'name'>;
		callId: VideoConference['_id'];
		rid: IRoom['_id'];
		title: string;
		/** Given only when the recipients can open it, which is what lets the notification navigate there. */
		room?: AtLeast<IRoom, 't' | 'name'>;
	}): Promise<void> {
		for (const recipient of recipients) {
			const text = i18n.t('You_were_invited_to_a_conference', { lng: recipient.language });

			void api.broadcast('notify.desktop', recipient._id, {
				title,
				text,
				// Keep it on screen until acted on — a call is worth interrupting for.
				requireInteraction: true,
				actions: [{ action: 'join', title: i18n.t('Join_call', { lng: recipient.language }) }],
				payload: {
					_id: callId,
					rid,
					sender: { _id: sender._id, username: sender.username as string, name: sender.name },
					...(room && { type: room.t, name: room.name }),
					conferenceId: callId,
					message: { msg: text },
					// The ringing popup plays the ringtone. Left unset this would also play the new-message sound,
					// so a call announced itself as a message arriving.
					audioNotificationValue: 'none',
				},
			});
		}
	}

	private async notifyUsersAddedToConference(
		adderId: IUser['_id'],
		memberIds: IUser['_id'][],
		callId: VideoConference['_id'],
		rid: IRoom['_id'],
	): Promise<void> {
		const [adder, members] = await Promise.all([
			Users.findOneById<Pick<IUser, '_id' | 'username' | 'name'>>(adderId, { projection: { username: 1, name: 1 } }),
			Users.find<Pick<IUser, '_id' | 'language'>>({ _id: { $in: memberIds } }, { projection: { language: 1 } }).toArray(),
		]);

		if (!adder) {
			return;
		}

		await this.notifyUsersAboutConference({
			recipients: members,
			sender: adder,
			callId,
			rid,
			title: adder.name || adder.username || '',
		});
	}

	/** Unlike a ring, this one can carry the room: they were just given access to it. */
	private async notifyUsersInvitedToConference(
		inviter: AtLeast<IUser, '_id' | 'username' | 'name'>,
		usernames: NonNullable<IUser['username']>[],
		callId: VideoConference['_id'],
		room: AtLeast<IRoom, '_id' | 't' | 'name' | 'fname'>,
	): Promise<void> {
		const invitedUsers = await Users.find<Pick<IUser, '_id' | 'language'>>(
			{ username: { $in: usernames } },
			{ projection: { language: 1 } },
		).toArray();

		await this.notifyUsersAboutConference({
			recipients: invitedUsers,
			sender: inviter,
			callId,
			rid: room._id,
			title: room.fname || room.name || '',
			room,
		});
	}

	/**
	 * The room a conference nobody picked a room for should hang off.
	 *
	 * Someone dialling an alias that does not exist yet has no room in mind, so the workspace names one in
	 * advance. `roomPick` stores an array of room references; the first usable one wins.
	 */
	public async getRidForExternalConference(): Promise<IRoom['_id'] | null> {
		const settingValue = settings.get('Pexip_Integration_PersistentChat_ExternalRoom');
		if (!Array.isArray(settingValue) || !settingValue.length) {
			return null;
		}

		for (const value of settingValue) {
			if (!value || typeof value !== 'object' || !value._id) {
				continue;
			}

			return value._id;
		}

		return null;
	}

	/** Where to send someone to take part in a conference from inside Rocket.Chat. */
	public async makePersistentChatUrlForConference(conferenceId: VideoConference['_id']): Promise<string> {
		const baseUrl = settings.get<string>('Site_Url');

		return `${baseUrl}/conference/${conferenceId}`;
	}

	/** Failing to subscribe somebody must not keep them out of the call, so this reports rather than throws. */
	private async addUserToConferenceDiscussion(conference: Pick<IVideoConference, 'discussionRid'>, uid: IUser['_id']): Promise<void> {
		if (!conference.discussionRid) {
			return;
		}

		const { discussionRid } = conference;

		try {
			await Room.addUserToRoom(discussionRid, { _id: uid });
		} catch (err) {
			logger.error({ msg: `Failed to add user to conference's discussion`, discussionRid, uid, err });
		}
	}

	public async getSchedulingOptions(email: string): Promise<ConferenceSchedulingOptions> {
		const user = await this.findActiveUserByEmail(email);
		if (!user) {
			return NO_SCHEDULING;
		}

		const profiles = await this.getSchedulingProfilesForUser(user._id);

		return {
			canSchedule: profiles.length > 0,
			profiles: profiles.map(({ id, nameSettingId, defaultName }) => ({ id, name: settings.get<string>(nameSettingId) || defaultName })),
		};
	}

	public async getSchedulingParticipants(email: string, invitees: string[]): Promise<ConferenceSchedulingParticipant[]> {
		const user = await this.findActiveUserByEmail(email);
		if (!user || !invitees.length || !(await this.getSchedulingProfilesForUser(user._id)).length) {
			return [];
		}

		const users = await Users.findActiveByEmailAddresses<Pick<IUser, '_id' | 'name' | 'username' | 'emails'>>(invitees, {
			projection: { name: 1, username: 1, emails: 1 },
		}).toArray();

		// The requester hosts anyway, and someone invited under two addresses is still one person.
		const listed = new Set<IUser['_id']>([user._id]);

		return invitees.flatMap((invitee) => {
			const address = invitee.trim().toLowerCase();
			const match = users.find(({ emails }) => emails?.some((entry) => entry.address.toLowerCase() === address));

			if (!match?.username || listed.has(match._id)) {
				return [];
			}

			listed.add(match._id);
			return [{ email: invitee, name: match.name || match.username, username: match.username }];
		});
	}

	public async scheduleConference(
		email: string,
		{ invitees, hosts, profile: profileId, title }: ConferenceScheduleRequest,
	): Promise<ScheduledConferenceInvitation> {
		const user = await this.findActiveUserByEmail(email);
		if (!user) {
			throw new Error('error-invalid-user');
		}

		const profile = SCHEDULING_PROFILES.find(({ id }) => id === profileId);
		if (!profile) {
			throw new Error('error-invalid-profile');
		}

		if (!(await this.getSchedulingProfilesForUser(user._id)).includes(profile)) {
			throw new Error('error-not-allowed');
		}

		const discussionRid = await this.createScheduledConferenceDiscussion(user._id, title);

		const data = {
			uid: user._id,
			requesterEmail: email,
			inviteeEmails: invitees,
			hostEmails: hosts,
			profile: profile.id,
			callType: profile.callType,
			discussionRid,
			...(title ? { title } : {}),
		};

		if (!profile.sipAlias) {
			return this.makeScheduledConferenceInvitation(await ScheduledConferences.create(data));
		}

		// Only dial-in needs one: whoever arrives through Rocket.Chat is let in as a guest without typing anything.
		const guestPin = this.makeGuestPin();
		const { _id, sipAlias } = await this.createScheduledConferenceWithSipAlias({ ...data, guestPin });
		return this.makeScheduledConferenceInvitation(_id, { sipAlias, guestPin });
	}

	private makeGuestPin(): string {
		return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
	}

	/** Everything the answer carries is also a placeholder in the invitation text, so a template can build its own links. */
	private makeScheduledConferenceInvitation(
		scheduledConferenceId: IScheduledConference['_id'],
		dialIn?: { sipAlias: string; guestPin: string },
	): ScheduledConferenceInvitation {
		const url = this.makeScheduledConferenceUrl(scheduledConferenceId);
		const hostname = new URL(settings.get<string>('Site_Url')).host;

		const template = dialIn
			? settings.get<string>('Pexip_Integration_Outlook_AddIn_Text_With_Alias')
			: settings.get<string>('Pexip_Integration_Outlook_AddIn_Text_Without_Alias');

		const text = (template || '')
			.replaceAll('{url}', url)
			.replaceAll('{scheduledConferenceId}', scheduledConferenceId)
			.replaceAll('{hostname}', hostname)
			.replaceAll('{sipAlias}', dialIn?.sipAlias || '')
			.replaceAll('{guestPin}', dialIn?.guestPin || '');

		return { url, scheduledConferenceId, hostname, ...dialIn, text };
	}

	public async initializeOrJoinScheduledConferenceById(
		scheduledConferenceId: IScheduledConference['_id'],
		uid: IUser['_id'],
	): Promise<VideoConference['_id']> {
		if (!settings.get('Pexip_Integration_Enabled')) {
			throw new Error('feature-disabled');
		}

		const scheduledConference = await ScheduledConferences.findOneById(scheduledConferenceId);
		if (!scheduledConference) {
			throw new Error('invalid-scheduled-conference');
		}

		return this.initializeOrJoinFromScheduledConference(scheduledConference, uid);
	}

	public async initializeScheduledConferenceBySipAlias(sipAlias: string): Promise<VideoConference['_id'] | null> {
		if (!settings.get('Pexip_Integration_Enabled')) {
			return null;
		}

		const scheduledConference = await ScheduledConferences.findOneBySipAlias(sipAlias);
		if (!scheduledConference) {
			return null;
		}

		return this.initializeOrJoinFromScheduledConference(scheduledConference);
	}

	private async findActiveUserByEmail(email: string): Promise<Pick<IUser, '_id'> | null> {
		const user = await Users.findOneByEmailAddress<Pick<IUser, '_id' | 'active'>>(email, { projection: { active: 1 } });

		return user?.active ? user : null;
	}

	/** Audio and video are each their own permission, and a dial-in number needs a third on top of either. */
	private async getSchedulingProfilesForUser(uid: IUser['_id']): Promise<SchedulingProfile[]> {
		// A booking is only worth handing out if a conference can actually be built from it.
		if (!settings.get('Pexip_Integration_Enabled') || !(await this.getRidForExternalConference())) {
			return [];
		}

		const [canBookAudio, canBookVideo, canReserveAlias] = await Promise.all([
			hasPermissionAsync(uid, 'schedule-conference-audio'),
			hasPermissionAsync(uid, 'schedule-conference'),
			Boolean(settings.get('Pexip_Integration_SIP_AddAlias')) && hasPermissionAsync(uid, 'schedule-conference-sip-alias'),
		]);

		return SCHEDULING_PROFILES.filter(
			({ callType, sipAlias }) => (callType === 'audio' ? canBookAudio : canBookVideo) && (!sipAlias || canReserveAlias),
		);
	}

	private async createScheduledConferenceDiscussion(uid: IUser['_id'], title?: string): Promise<IRoom['_id']> {
		const rid = await this.getRidForExternalConference();
		if (!rid) {
			throw new Error('invalid-room');
		}

		const requester = await Users.findOneById(uid);
		if (!requester) {
			throw new Error('invalid-user');
		}

		return this.createDiscussionForConferenceData(rid, requester, requester.username ? [requester.username] : [], title);
	}

	/** The booking's discussion, replaced with a new one if the room has been deleted since. */
	private async getScheduledConferenceDiscussion(scheduledConference: IScheduledConference): Promise<IRoom['_id']> {
		const { _id, discussionRid, uid, title } = scheduledConference;

		if (discussionRid && (await Rooms.findOneById(discussionRid, { projection: { _id: 1 } }))) {
			return discussionRid;
		}

		const newDiscussionRid = await this.createScheduledConferenceDiscussion(uid, title);
		await ScheduledConferences.setDiscussionRidById(_id, newDiscussionRid);

		return newDiscussionRid;
	}

	private makeScheduledConferenceUrl(scheduledConferenceId: IScheduledConference['_id']): string {
		const baseUrl = settings.get<string>('Site_Url').replace(/\/+$/, '');

		return `${baseUrl}/conference/${scheduledConferenceId}?scheduled=1`;
	}

	/**
	 * The conference running for a booking, starting one if none is.
	 *
	 * Always built on the requester's behalf — they are the host however the booking was reached. `uid` is
	 * whoever is arriving from inside Rocket.Chat, if anyone; a SIP endpoint dialling in has no user.
	 */
	private async initializeOrJoinFromScheduledConference(
		scheduledConference: IScheduledConference,
		uid?: IUser['_id'],
	): Promise<VideoConference['_id']> {
		const conference =
			(await this.findLiveConferenceFromSchedule(scheduledConference._id)) ||
			(await this.createConferenceFromSchedule(scheduledConference));

		if (uid) {
			await this.addUserToConferenceDiscussion(conference, uid);
		}

		return conference._id;
	}

	private async findLiveConferenceFromSchedule(
		scheduledConferenceId: IScheduledConference['_id'],
	): Promise<Pick<IVideoConference, '_id' | 'discussionRid'> | null> {
		return VideoConferenceModel.findOneLiveByScheduledConferenceId(scheduledConferenceId, { projection: { discussionRid: 1 } });
	}

	private async createConferenceFromSchedule(
		scheduledConference: IScheduledConference,
	): Promise<Pick<IVideoConference, '_id' | 'discussionRid'>> {
		const rid = await this.getRidForExternalConference();
		if (!rid) {
			throw new Error('invalid-room');
		}

		const requester = await Users.findOneById(scheduledConference.uid);
		if (!requester) {
			throw new Error('invalid-user');
		}

		const discussionRid = await this.getScheduledConferenceDiscussion(scheduledConference);
		const hosts = await this.findScheduledConferenceHosts(scheduledConference);

		let callId: VideoConference['_id'];
		try {
			callId = await VideoConferenceModel.createGroup({
				rid,
				createdBy: {
					_id: requester._id,
					name: requester.name as string,
					username: requester.username as string,
				},
				// Empty leaves the name to the room, like any conference nobody titled.
				title: scheduledConference.title || scheduledConference.sipAlias || '',
				providerName: 'core.pexip',
				sipAlias: scheduledConference.sipAlias,
				discussionRid,
				scheduledConferenceId: scheduledConference._id,
				callType: scheduledConference.callType,
				hosts,
				...(scheduledConference.guestPin ? { providerData: { guestPin: scheduledConference.guestPin } } : {}),
			});
		} catch (err) {
			// Somebody else reached the booking at the same moment and their conference was saved first.
			const winner = isDuplicateKeyError(err) ? await this.findLiveConferenceFromSchedule(scheduledConference._id) : null;

			if (!winner) {
				throw err;
			}

			return winner;
		}

		await this.addScheduledConferenceMembers(
			{ _id: callId, discussionRid },
			{
				_id: requester._id,
				username: requester.username as string,
				name: requester.name as string,
				avatarETag: requester.avatarETag as string,
			},
			// A host who was left off the invitee list was still meant to be there.
			[...new Set([...scheduledConference.inviteeEmails, ...(scheduledConference.hostEmails || [])])],
		);

		return { _id: callId, discussionRid };
	}

	/** The extra hosts the booking named who have accounts today; the requester hosts already, as the creator. */
	private async findScheduledConferenceHosts({ uid, hostEmails }: IScheduledConference): Promise<IUser['_id'][]> {
		if (!hostEmails?.length) {
			return [];
		}

		const hosts = await Users.findActiveByEmailAddresses<Pick<IUser, '_id'>>(hostEmails, { projection: { _id: 1 } }).toArray();

		return hosts.map(({ _id }) => _id).filter((_id) => _id !== uid);
	}

	/**
	 * Lists everyone the booking names as members, not yet in the call, and subscribes the invitees to its chat.
	 *
	 * Nobody is rung: they come in from the calendar. Like `addUserToConferenceDiscussion`, this reports rather
	 * than throws, since the conference is already running.
	 */
	private async addScheduledConferenceMembers(
		conference: Pick<IVideoConference, '_id' | 'discussionRid'>,
		requester: Required<Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'>>,
		inviteeEmails: string[],
	): Promise<void> {
		try {
			const invitees = inviteeEmails.length
				? await Users.findActiveByEmailAddresses<Required<Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag'>>>(inviteeEmails, {
						projection: { username: 1, name: 1, avatarETag: 1 },
					}).toArray()
				: [];

			const ts = new Date();
			for (const member of [requester, ...invitees.filter(({ _id }) => _id !== requester._id)]) {
				await VideoConferenceModel.addMemberById(conference._id, { ...member, ts });
			}

			this.notifyConferenceUpdate(conference._id);

			await Promise.all(invitees.map(({ _id }) => this.addUserToConferenceDiscussion(conference, _id)));
		} catch (err) {
			logger.error({ msg: 'Failed to add the invitees to a scheduled conference', conferenceId: conference._id, err });
		}
	}

	/**
	 * The conference a dialled alias stands for, creating it if this is the first person to ask.
	 *
	 * An alias can be handed out before the conference behind it exists — a scheduled invitation carries the
	 * number, and whoever dials first brings the call into being. So this is both "join" and "create", and
	 * everyone after the first is simply subscribed to the chat that is already there. A booked alias builds its
	 * conference from the booking; any other is taken as it comes.
	 */
	public async initializeOrJoinScheduledConference(sipAlias: string, uid: IUser['_id']): Promise<VideoConference['_id']> {
		if (!settings.get('Pexip_Integration_Enabled') || !settings.get('Pexip_Integration_SIP_AddAlias')) {
			throw new Error('feature-disabled');
		}

		const scheduledConference = await ScheduledConferences.findOneBySipAlias(sipAlias);
		if (scheduledConference) {
			return this.initializeOrJoinFromScheduledConference(scheduledConference, uid);
		}

		const providerName = 'core.pexip';

		const existing = await VideoConferenceModel.findOneByProviderNameAndSipAlias(providerName, sipAlias, {
			projection: { discussionRid: 1 },
		});

		if (existing) {
			await this.addUserToConferenceDiscussion(existing, uid);
			return existing._id;
		}

		const rid = await this.getRidForExternalConference();
		if (!rid) {
			throw new Error('invalid-room');
		}

		const user = await Users.findOneById(uid);
		if (!user) {
			throw new Error('invalid-user');
		}

		// Before the conference, not after: `createGroup` takes the discussion, so the chat has to exist first.
		const discussionRid = await this.createDiscussionForConferenceData(rid, user, user.username ? [user.username] : []);

		return VideoConferenceModel.createGroup({
			rid,
			createdBy: {
				_id: uid,
				name: user.name as string,
				username: user.username as string,
			},
			// TODO: custom title
			title: sipAlias,
			providerName,
			// No `ringing`: nobody is being asked to answer — whoever dials the alias arrives of their own accord.
			sipAlias,
			discussionRid,
		});
	}

	private async getRoomForDiscussion(
		baseRoom: IRoom['_id'],
		childRoomIds: IRoom['_id'][] = [],
	): Promise<Pick<IRoom, '_id' | 't' | 'name' | 'fname' | 'usernames' | 'teamId' | 'prid'>> {
		const room = await Rooms.findOneById<Pick<IRoom, '_id' | 't' | 'name' | 'fname' | 'usernames' | 'teamId' | 'prid'>>(baseRoom, {
			projection: { t: 1, name: 1, fname: 1, usernames: 1, teamId: 1, prid: 1 },
		});
		if (!room) {
			throw new Error('invalid-room');
		}

		if (room.prid) {
			if (childRoomIds.includes(room.prid)) {
				throw new Error('Room has circular reference.');
			}

			return this.getRoomForDiscussion(room.prid, [...childRoomIds, room._id]);
		}

		return room;
	}

	private async createDiscussionForConference(
		call: AtLeast<VideoConference, '_id' | 'rid' | 'createdBy'>,
		participants: NonNullable<IUser['username']>[],
		createdBy?: IUser,
	): Promise<void> {
		const user = call.createdBy._id === createdBy?._id ? createdBy : await Users.findOneById(call.createdBy._id);
		if (!user) {
			throw new Error('invalid-user');
		}

		const discussionRid = await this.createDiscussionForConferenceData(call.rid, user, participants);

		return this.assignDiscussionToConference(call._id, discussionRid);
	}

	/**
	 * The discussion itself, off whatever room the given one hangs from, and nothing else.
	 *
	 * Separate from `createDiscussionForConference` because a conference reached over SIP has its chat created
	 * *before* the conference record exists — the alias is dialled first and the conference is built around it.
	 * A `name` given replaces the one worked out from the room and the participants.
	 */
	private async createDiscussionForConferenceData(
		rid: IRoom['_id'],
		createdBy: IUser,
		participants: NonNullable<IUser['username']>[],
		name?: string,
	): Promise<IRoom['_id']> {
		const room = await this.getRoomForDiscussion(rid);
		const fname = name || (await this.getDiscussionDisplayName(room, participants));

		const type = await roomCoordinator.getRoomDirectives(room.t).getDiscussionType(room);

		const discussion = await createRoom(
			type,
			Random.id(),
			createdBy,
			[],
			false,
			false,
			{
				fname,
				prid: room._id,
				encrypted: false,
			},
			{
				creator: createdBy._id,
				subscriptionExtra: {
					open: false,
				},
			},
		);

		return discussion._id;
	}

	public async assignDiscussionToConference(callId: VideoConference['_id'], rid: IRoom['_id'] | undefined): Promise<void> {
		// Ensures the specified rid is a valid room
		const room = rid ? await Rooms.findOneById<Pick<IRoom, '_id' | 'prid'>>(rid, { projection: { prid: 1 } }) : null;
		if (rid && !room) {
			throw new Error('invalid-room-id');
		}

		const call = await VideoConferenceModel.findOneById(callId, { projection: { rid: 1, users: 1, messages: 1 } });
		if (!call) {
			return;
		}

		if (rid === undefined) {
			await VideoConferenceModel.unsetDiscussionRidById(callId);
		} else {
			await VideoConferenceModel.setDiscussionRidById(callId, rid);
		}

		try {
			if (room) {
				// Room members who never joined the call are included on purpose: the discussion is where they
				// catch up on a conversation that moved out from under them.
				const roomMemberIds = (await Subscriptions.findByRoomId(call.rid, { projection: { 'u._id': 1 } }).toArray()).map(({ u }) => u._id);
				const recipients = new Set([...call.users.map(({ _id }) => _id), ...roomMemberIds]);

				await Promise.all([...recipients].map((uid) => this.addUserToDiscussion(room._id, uid)));
			}
		} finally {
			// Tell every participant's client that the conference's chat moved, so an open conference view
			// can follow it.
			this.notifyConferenceUpdate(callId);
			// Also refresh the in-room conference message block, which listens on `notify-room/videoconf`
			// (the same channel used when users join), so its "Join discussion" button updates.
			this.notifyVideoConfUpdate(call.rid, callId);
		}
	}

	private async addUserToDiscussion(rid: IRoom['_id'], uid: IUser['_id']): Promise<void> {
		try {
			await Room.addUserToRoom(rid, { _id: uid }, undefined, { skipSystemMessage: true, createAsHidden: true });
		} catch (err) {
			// Ignore any errors here so that the subscription doesn't block the user from participating in the conference.
			logger.error({
				name: 'Error trying to subscribe user to discussion',
				err,
				rid,
				uid,
			});
		}
	}
}
