import {
	Authorization,
	ClientSafeError,
	type IFederationMatrixService,
	Message,
	MeteorService,
	Room,
	ServiceClass,
	Settings,
} from '@rocket.chat/core-services';
import {
	isDeletedMessage,
	isMessageFromMatrixFederation,
	isQuoteAttachment,
	isRoomNativeFederated,
	isUserNativeFederated,
	UserStatus,
} from '@rocket.chat/core-typings';
import type {
	MessageQuoteAttachment,
	IMatrixRTCMembership,
	IMessage,
	IRoom,
	IUser,
	IRoomNativeFederated,
	ISubscription,
	IVideoConference,
	VideoConferenceFederation,
} from '@rocket.chat/core-typings';
import {
	eventIdSchema,
	roomIdSchema,
	userIdSchema,
	federationSDK,
	FederationRequestError,
	FederationValidationError,
} from '@rocket.chat/federation-sdk';
import type { EventID, FileMessageType, PduForType, PresenceState } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';
import { Users, Subscriptions, Messages, Rooms } from '@rocket.chat/models';

import { findDisallowedDomains } from './allowList';
import { createOrUpdateFederatedUser } from './helpers/createOrUpdateFederatedUser';
import { extractDomainFromMatrixUserId } from './helpers/extractDomainFromMatrixUserId';
import { getThreadMessageId } from './helpers/getThreadMessageId';
import { handleMediaMessage } from './helpers/handleMediaMessage';
import {
	toExternalMessageFormat,
	toExternalQuoteMessageFormat,
	toInternalMessageFormat,
	toInternalQuoteMessageFormat,
} from './helpers/message.parsers';
import { validateFederatedUsername } from './helpers/validateFederatedUsername';
import {
	declineRTCSession,
	getRemoteLiveKitToken,
	joinRTCSession,
	leaveRTCSession,
	closeRTCMediaRoom,
	notifyRTCSession,
	sendRTCHand,
	sendRTCReaction,
} from './matrixrtc';
import { MatrixMediaService } from './services/MatrixMediaService';
import { shortnameToUnicode } from './utils/emojiConverter';

export const fileTypes: Record<string, FileMessageType> = {
	image: 'm.image',
	video: 'm.video',
	audio: 'm.audio',
	file: 'm.file',
};

export class FederationMatrix extends ServiceClass implements IFederationMatrixService {
	protected name = 'federation-matrix';

	private serverName: string;

	private serviceEnabled: boolean;

	private processEDUTyping: boolean;

	private processEDUPresence: boolean;

	private processEDUReceipt: boolean;

	private validateUserDomain: boolean;

	private readonly logger = new Logger(this.name);

	override async created(): Promise<void> {
		this.onSettingChanged('Federation_Service_Domain', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'string') {
				this.serverName = value;
			}
		});

		this.onSettingChanged('Federation_Service_Enabled', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'boolean') {
				this.serviceEnabled = value;
			}
		});

		this.onSettingChanged('Federation_Service_EDU_Process_Typing', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'boolean') {
				this.processEDUTyping = value;
			}
		});

		this.onSettingChanged('Federation_Service_EDU_Process_Presence', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'boolean') {
				this.processEDUPresence = value;
			}
		});

		this.onSettingChanged('Federation_Service_EDU_Process_Receipt', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'boolean') {
				this.processEDUReceipt = value;
			}
		});

		this.onSettingChanged('Federation_Service_Validate_User_Domain', async ({ setting }): Promise<void> => {
			const { value } = setting;
			if (typeof value === 'boolean') {
				this.validateUserDomain = value;
			}
		});

		this.onEvent(
			'presence.status',
			async ({ user }: { user: Pick<IUser, '_id' | 'username' | 'status' | 'statusText' | 'name' | 'roles'> }): Promise<void> => {
				if (!this.processEDUPresence) {
					return;
				}

				if (!user.username || !user.status || user.username.includes(':')) {
					return;
				}
				const localUser = await Users.findOneByUsername(user.username, {
					projection: { _id: 1, username: 1, federated: 1, federation: 1 },
				});
				if (!localUser?.username) {
					return;
				}

				// TODO: Check if it should exclude himself from the list
				const roomsUserIsMemberOf = await Subscriptions.findUserFederatedRoomIds(localUser._id).toArray();
				const statusMap: Record<UserStatus, PresenceState> = {
					[UserStatus.ONLINE]: 'online',
					[UserStatus.OFFLINE]: 'offline',
					[UserStatus.AWAY]: 'unavailable',
					[UserStatus.BUSY]: 'unavailable',
					[UserStatus.DISABLED]: 'offline',
				};
				const userMui = isUserNativeFederated(localUser) ? localUser.federation.mui : `@${localUser.username}:${this.serverName}`;

				void federationSDK.sendPresenceUpdateToRooms(
					[
						{
							user_id: userMui,
							presence: statusMap[user.status] || 'offline',
						},
					],
					roomsUserIsMemberOf.map(({ externalRoomId }) => externalRoomId).filter(Boolean),
				);
			},
		);

		this.onEvent('room.user-activity', async ({ rid, uid, activities }): Promise<void> => {
			try {
				await this.notifyUserTyping(rid, uid, activities.includes('user-typing'));
			} catch (err) {
				this.logger.error({ msg: 'Failed to forward typing activity to federation', rid, err });
			}
		});

		this.onEvent('user.avatarUpdate', async ({ username, avatarETag }): Promise<void> => {
			if (!username || username.includes(':')) {
				return;
			}

			const localUser = await Users.findOneByUsername(username, {
				projection: { _id: 1, username: 1, name: 1, federated: 1, federation: 1 },
			});

			if (!localUser?.username) {
				return;
			}

			if (isUserNativeFederated(localUser)) {
				this.logger.warn(`Skipping avatar update for federated user ${username} (remote user)`);
				return;
			}

			this.logger.info(`Sending avatar update for ${username} to federated rooms`);

			const matrixUserId = `@${localUser.username}:${this.serverName}`;

			// if no avatarETag is provided, it means the user removed his avatar, so we need to send an empty string to Matrix to remove the avatar from their side as well
			const avatarUrl = avatarETag ? `mxc://${this.serverName}/${avatarETag}` : null;

			const roomsUserIsMemberOf = Subscriptions.findUserFederatedRoomIds(localUser._id);

			// TODO add user avatar update events to a fanout queue
			for await (const { externalRoomId } of roomsUserIsMemberOf) {
				if (!externalRoomId) {
					continue;
				}

				try {
					await federationSDK.updateUserProfile(externalRoomId, matrixUserId, {
						displayname: localUser.name || localUser.username,
						avatar_url: avatarUrl,
					});
					this.logger.debug({ msg: 'Sent avatar update', username, roomId: externalRoomId });
				} catch (error) {
					this.logger.error({ err: error, msg: `Failed to send avatar update for ${username} to room ${externalRoomId}` });
				}
			}
		});
	}

	override async started(): Promise<void> {
		this.serverName = (await Settings.get<string>('Federation_Service_Domain')) || '';
		this.serviceEnabled = (await Settings.get<boolean>('Federation_Service_Enabled')) || false;
		this.processEDUTyping = (await Settings.get<boolean>('Federation_Service_EDU_Process_Typing')) || false;
		this.processEDUPresence = (await Settings.get<boolean>('Federation_Service_EDU_Process_Presence')) || false;
		this.processEDUReceipt = (await Settings.get<boolean>('Federation_Service_EDU_Process_Receipt')) || false;
		this.validateUserDomain = (await Settings.get<boolean>('Federation_Service_Validate_User_Domain')) || false;
	}

	async createRoom(room: IRoom, owner: IUser): Promise<{ room_id: string; event_id: string }> {
		if (room.t !== 'c' && room.t !== 'p') {
			throw new Error('Room is not a public or private room');
		}

		try {
			const matrixUserId = userIdSchema.parse(`@${owner.username}:${this.serverName}`);
			const roomName = room.name || room.fname || 'Untitled Room';

			// canonical alias computed from name
			const matrixRoomResult = await federationSDK.createRoom(matrixUserId, roomName, room.t === 'c' ? 'public' : 'invite');

			this.logger.debug({ msg: 'Matrix room created', response: matrixRoomResult });

			if (room.topic) {
				await federationSDK.setRoomTopic(matrixRoomResult.room_id, matrixUserId, room.topic);
			}

			await Rooms.setAsFederated(room._id, { mrid: matrixRoomResult.room_id, origin: this.serverName });

			// Members are NOT invited here - invites are sent via beforeAddUserToRoom callback.

			this.logger.debug({ msg: 'Room creation completed successfully', roomId: room._id });

			return matrixRoomResult;
		} catch (err) {
			this.logger.error({ msg: 'Failed to create room', err });
			throw err;
		}
	}

	async findUsersFromDisallowedDomains(usernames: string[]): Promise<string[]> {
		const remoteUsers = usernames
			.filter(validateFederatedUsername)
			.map((username) => ({ username, domain: extractDomainFromMatrixUserId(username) }))
			.filter(({ domain }) => domain.toLowerCase() !== this.serverName.toLowerCase());
		if (!remoteUsers.length) {
			return [];
		}

		const disallowedDomains = await findDisallowedDomains(remoteUsers.map(({ domain }) => domain));
		return remoteUsers.filter(({ domain }) => disallowedDomains.includes(domain)).map(({ username }) => username);
	}

	private async assertDomainsAllowed(usernames: string[]): Promise<void> {
		if ((await this.findUsersFromDisallowedDomains(usernames)).length) {
			throw new ClientSafeError('error-federation-domain-not-allowed', "This domain isn't allowed for federation by your administrator");
		}
	}

	async ensureFederatedUsersExistLocally(usernames: string[]): Promise<void> {
		try {
			this.logger.debug({ msg: 'Ensuring federated users exist locally before DM creation', memberCount: usernames.length });

			const federatedUsers = usernames.filter(validateFederatedUsername);
			for (const username of federatedUsers) {
				const existingUser = await Users.findOneByUsername(username);
				if (existingUser && isUserNativeFederated(existingUser)) {
					continue;
				}

				await createOrUpdateFederatedUser({
					username,
					name: username,
					origin: extractDomainFromMatrixUserId(username),
				});
			}
		} catch (err) {
			this.logger.error({ msg: 'Failed to ensure federated users exist locally', err });
			throw err;
		}
	}

	async createDirectMessageRoom(memberUsernames: string[], creatorId: IUser['_id']): Promise<{ mrid: string; origin: string }> {
		this.logger.debug({ msg: 'Creating direct message room in Matrix', memberCount: memberUsernames.length });

		const creator = await Users.findOneById<Pick<IUser, 'username'>>(creatorId, { projection: { username: 1 } });
		if (!creator?.username) {
			throw new Error('Creator not found');
		}

		const members = memberUsernames
			.filter((username) => username !== creator.username)
			.map((username) => userIdSchema.parse(validateFederatedUsername(username) ? username : `@${username}:${this.serverName}`));

		await this.assertDomainsAllowed(members);

		let mrid: string;
		try {
			mrid = await federationSDK.createDirectMessage({
				creatorUserId: userIdSchema.parse(`@${creator.username}:${this.serverName}`),
				members,
			});
		} catch (err) {
			this.logger.error({ msg: 'Failed to create direct message room', err });
			if (err instanceof FederationValidationError) {
				throw toClientSafeError(err);
			}
			throw err;
		}

		await this.ensureFederatedUsersExistLocally(memberUsernames);

		this.logger.debug({ msg: 'Direct message room creation completed successfully', mrid });

		return { mrid, origin: this.serverName };
	}

	private getMatrixMessageType(mimeType?: string): FileMessageType {
		const mainType = mimeType?.split('/')[0];
		if (!mainType) {
			return fileTypes.file;
		}

		return fileTypes[mainType] ?? fileTypes.file;
	}

	private async handleFileMessage(
		message: IMessage,
		matrixRoomId: string,
		matrixUserId: string,
		matrixDomain: string,
	): Promise<{ eventId: string } | null> {
		if (!message.files || message.files.length === 0) {
			return null;
		}

		const replyToMessage = await this.handleThreadedMessage(message, matrixRoomId, matrixUserId, matrixDomain);
		const quoteMessage = await this.handleQuoteMessage(message, matrixRoomId, matrixUserId, matrixDomain);
		try {
			let lastEventId: { eventId: string } | null = null;

			// TODO handle multiple files, we currently save thumbs on files[], we need to flag them as thumb so we can ignore them here
			const [file] = message.files;

			const mxcUri = await MatrixMediaService.prepareLocalFileForMatrix(file._id, matrixDomain, matrixRoomId);

			const msgtype = this.getMatrixMessageType(file.type);
			const fileContent = {
				body: file.name,
				msgtype,
				url: mxcUri,
				info: {
					mimetype: file.type,
					size: file.size,
				},
			};

			lastEventId = await federationSDK.sendFileMessage(
				roomIdSchema.parse(matrixRoomId),
				fileContent,
				userIdSchema.parse(matrixUserId),
				replyToMessage || quoteMessage,
			);

			return lastEventId;
		} catch (err) {
			this.logger.error({
				msg: 'Failed to handle file message',
				messageId: message._id,
				err,
			});
			throw err;
		}
	}

	private async handleTextMessage(
		message: IMessage,
		matrixRoomId: string,
		matrixUserId: string,
		matrixDomain: string,
	): Promise<{ eventId: string } | null> {
		const parsedMessage = await toExternalMessageFormat({
			message: message.msg,
			externalRoomId: matrixRoomId,
			homeServerDomain: matrixDomain,
		});

		const replyToMessage = await this.handleThreadedMessage(message, matrixRoomId, matrixUserId, matrixDomain);
		const quoteMessage = await this.handleQuoteMessage(message, matrixRoomId, matrixUserId, matrixDomain);

		return federationSDK.sendMessage(
			roomIdSchema.parse(matrixRoomId),
			message.msg,
			parsedMessage,
			userIdSchema.parse(matrixUserId),
			replyToMessage || quoteMessage,
		);
	}

	private async handleThreadedMessage(message: IMessage, matrixRoomId: string, matrixUserId: string, matrixDomain: string) {
		if (!message.tmid) {
			return;
		}

		const threadRootMessage = await Messages.findOneById(message.tmid);
		const threadRootEventId = threadRootMessage?.federation?.eventId;

		if (!threadRootEventId) {
			throw new Error('Thread root event ID not found');
		}

		const quoteMessageEventId = message.attachments?.some((attachment) => isQuoteAttachment(attachment) && Boolean(attachment.message_link))
			? (await this.getQuoteMessage(message, matrixRoomId, matrixUserId, matrixDomain))?.eventToReplyTo
			: undefined;

		const latestThreadMessage = !quoteMessageEventId
			? (await Messages.findLatestFederationThreadMessageByTmid(message.tmid, message._id))?.federation?.eventId ||
				eventIdSchema.parse(threadRootEventId)
			: undefined;

		if (!quoteMessageEventId && !latestThreadMessage) {
			throw new Error('No event to reply to found');
		}

		const eventToReplyToNormalized = eventIdSchema.parse(quoteMessageEventId ?? latestThreadMessage);

		if (quoteMessageEventId) {
			return { threadEventId: eventIdSchema.parse(threadRootEventId), replyToEventId: eventToReplyToNormalized };
		}
		return { threadEventId: eventIdSchema.parse(threadRootEventId), latestThreadEventId: eventToReplyToNormalized };
	}

	private async handleQuoteMessage(message: IMessage, matrixRoomId: string, matrixUserId: string, matrixDomain: string) {
		if (!message.attachments?.some((attachment) => isQuoteAttachment(attachment) && Boolean(attachment.message_link))) {
			return;
		}
		const quoteMessage = await this.getQuoteMessage(message, matrixRoomId, matrixUserId, matrixDomain);
		if (!quoteMessage) {
			throw new Error('Failed to retrieve quote message');
		}
		return {
			replyToEventId: eventIdSchema.parse(quoteMessage.eventToReplyTo),
		};
	}

	async sendMessage(message: IMessage, room: IRoomNativeFederated, user: IUser): Promise<void> {
		try {
			const userMui = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

			let result;
			if (message.files && message.files.length > 0) {
				result = await this.handleFileMessage(message, room.federation.mrid, userMui, this.serverName);
			} else {
				result = await this.handleTextMessage(message, room.federation.mrid, userMui, this.serverName);
			}

			if (!result) {
				throw new Error('Failed to send message to Matrix - no result returned');
			}

			await Messages.setFederationEventIdById(message._id, result.eventId);

			this.logger.debug({ msg: 'Message sent to Matrix successfully', eventId: result.eventId });
		} catch (err) {
			this.logger.error({ msg: 'Failed to send message to Matrix', err });
			throw err;
		}
	}

	private async getQuoteMessage(
		message: IMessage,
		matrixRoomId: string,
		matrixUserId: string,
		matrixDomain: string,
	): Promise<{ formattedMessage: string; rawMessage: string; eventToReplyTo: string } | undefined> {
		if (!message.attachments) {
			return;
		}
		const messageLink = (
			message.attachments.find((attachment) => isQuoteAttachment(attachment) && Boolean(attachment.message_link)) as MessageQuoteAttachment
		).message_link;

		if (!messageLink) {
			return;
		}
		const messageToReplyToId = messageLink.includes('msg=') && messageLink?.split('msg=').pop();
		if (!messageToReplyToId) {
			return;
		}
		const messageToReplyTo = await Messages.findOneById(messageToReplyToId);
		if (!messageToReplyTo?.federation?.eventId) {
			return;
		}

		const { formattedMessage, message: rawMessage } = await toExternalQuoteMessageFormat({
			externalRoomId: matrixRoomId,
			eventToReplyTo: messageToReplyTo.federation?.eventId,
			originalEventSender: matrixUserId,
			message: message.msg,
			homeServerDomain: matrixDomain,
		});

		return {
			formattedMessage,
			rawMessage,
			eventToReplyTo: messageToReplyTo.federation.eventId,
		};
	}

	async deleteMessage(matrixRoomId: string, message: IMessage): Promise<void> {
		try {
			if (!isMessageFromMatrixFederation(message) || isDeletedMessage(message)) {
				return;
			}

			const matrixEventId = message.federation?.eventId;
			if (!matrixEventId) {
				throw new Error(`No Matrix event ID mapping found for message ${message._id}`);
			}

			// TODO fix branded EventID and remove type casting
			// TODO message.u?.username is not the user who removed the message
			const eventId = await federationSDK.redactMessage(roomIdSchema.parse(matrixRoomId), eventIdSchema.parse(matrixEventId));

			this.logger.debug({ msg: 'Message redaction sent to Matrix successfully', eventId });
		} catch (err) {
			this.logger.error({ msg: 'Failed to send redaction to Matrix', err });
			throw err;
		}
	}

	async inviteUsersToRoom(room: IRoomNativeFederated, matrixUsersUsername: string[], inviter: IUser): Promise<void> {
		// An invite from a remote user was already checked when it came in
		if (!isUserNativeFederated(inviter)) {
			await this.assertDomainsAllowed(matrixUsersUsername);
		}

		try {
			const inviterUserId = `@${inviter.username}:${this.serverName}`;

			await Promise.all(
				matrixUsersUsername.map(async (username) => {
					if (validateFederatedUsername(username)) {
						return federationSDK.inviteUserToRoom(
							userIdSchema.parse(username),
							roomIdSchema.parse(room.federation.mrid),
							userIdSchema.parse(inviterUserId),
						);
					}

					// if inviter is an external user it means we receive the invite from the endpoint
					// since we accept from there we can skip accepting here
					if (isUserNativeFederated(inviter)) {
						this.logger.debug('Inviter is native federated, skip accept invite');
						return;
					}

					return federationSDK.inviteUserToRoom(
						userIdSchema.parse(`@${username}:${this.serverName}`),
						roomIdSchema.parse(room.federation.mrid),
						userIdSchema.parse(inviterUserId),
					);
				}),
			);
		} catch (err) {
			this.logger.error({ msg: 'Failed to invite a user to Matrix', err });
			throw err;
		}
	}

	async sendReaction(messageId: string, reaction: string, user: IUser): Promise<void> {
		try {
			const message = await Messages.findOneById(messageId);
			if (!message) {
				throw new Error(`Message ${messageId} not found`);
			}

			const room = await Rooms.findOneById(message.rid);
			if (!room || !isRoomNativeFederated(room)) {
				throw new Error(`No Matrix room mapping found for room ${message.rid}`);
			}

			const matrixEventId = message.federation?.eventId;
			if (!matrixEventId) {
				throw new Error(`No Matrix event ID mapping found for message ${messageId}`);
			}

			const reactionKey = shortnameToUnicode(reaction);

			const userMui = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

			const eventId = await federationSDK.sendReaction(
				roomIdSchema.parse(room.federation.mrid),
				eventIdSchema.parse(matrixEventId),
				reactionKey,
				userIdSchema.parse(userMui),
			);

			await Messages.setFederationReactionEventId(user.username || '', messageId, reaction, eventId);

			this.logger.debug({ eventId, msg: 'Reaction sent to Matrix successfully' });
		} catch (err) {
			this.logger.error({ msg: 'Failed to send reaction to Matrix', err });
			throw err;
		}
	}

	async removeReaction(messageId: string, reaction: string, user: IUser, oldMessage: IMessage): Promise<void> {
		try {
			const message = await Messages.findOneById(messageId);
			if (!message) {
				this.logger.error({ messageId, msg: 'Message not found' });
				return;
			}

			const targetEventId = message.federation?.eventId;
			if (!targetEventId) {
				this.logger.warn({ msg: 'No federation event ID found for message', messageId });
				return;
			}

			const room = await Rooms.findOneById(message.rid);
			if (!room || !isRoomNativeFederated(room)) {
				this.logger.error({ rid: message.rid, msg: 'No Matrix room mapping found for room' });
				return;
			}

			const reactionKey = shortnameToUnicode(reaction);

			const userMui = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

			const reactionData = oldMessage.reactions?.[reaction];
			if (!reactionData?.federationReactionEventIds) {
				return;
			}

			for (const [eventId, username] of Object.entries(reactionData.federationReactionEventIds)) {
				if (username !== user.username) {
					continue;
				}

				const redactionEventId = await federationSDK.unsetReaction(
					roomIdSchema.parse(room.federation.mrid),
					eventIdSchema.parse(eventId),
					reactionKey,
					userIdSchema.parse(userMui),
				);
				if (!redactionEventId) {
					this.logger.warn('No reaction event found to remove in Matrix');
					return;
				}

				await Messages.unsetFederationReactionEventId(eventId, messageId, reaction);
				break;
			}
		} catch (err) {
			this.logger.error({ msg: 'Failed to remove reaction from Matrix', err });
			throw err;
		}
	}

	async getEventById(eventId: EventID) {
		return federationSDK.getEventById(eventId);
	}

	async leaveRoom(roomId: string, user: IUser, kicker?: IUser): Promise<void> {
		if (kicker && isUserNativeFederated(kicker)) {
			this.logger.debug('Only local users can remove others, ignoring action');
			return;
		}

		try {
			const room = await Rooms.findOneById(roomId);
			if (!room || !isRoomNativeFederated(room)) {
				this.logger.debug({ msg: 'Room is not federated, skipping leave operation', roomId });
				return;
			}

			const actualMatrixUserId = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

			await federationSDK.leaveRoom(roomIdSchema.parse(room.federation.mrid), userIdSchema.parse(actualMatrixUserId));

			this.logger.info({ msg: 'User left Matrix room successfully', username: user.username, roomId: room.federation.mrid });
		} catch (err) {
			this.logger.error({ msg: 'Failed to leave room in Matrix', err });
			throw err;
		}
	}

	async kickUser(room: IRoomNativeFederated, removedUser: IUser, userWhoRemoved: IUser): Promise<void> {
		try {
			const actualKickedMatrixUserId = isUserNativeFederated(removedUser)
				? removedUser.federation.mui
				: `@${removedUser.username}:${this.serverName}`;

			const actualSenderMatrixUserId = isUserNativeFederated(userWhoRemoved)
				? userWhoRemoved.federation.mui
				: `@${userWhoRemoved.username}:${this.serverName}`;

			await federationSDK.kickUser(
				roomIdSchema.parse(room.federation.mrid),
				userIdSchema.parse(actualKickedMatrixUserId),
				userIdSchema.parse(actualSenderMatrixUserId),
				`Kicked by ${userWhoRemoved.username}`,
			);

			this.logger.info({
				msg: 'User was kicked from Matrix room',
				kickedUsername: removedUser.username,
				roomId: room.federation.mrid,
				performedBy: userWhoRemoved.username,
			});
		} catch (err) {
			this.logger.error({ msg: 'Failed to kick user from Matrix room', err });
			throw err;
		}
	}

	async unbanUser(room: IRoomNativeFederated, unbannedUser: IUser, userWhoUnbanned: IUser): Promise<void> {
		try {
			const actualUnbannedMatrixUserId = isUserNativeFederated(unbannedUser)
				? unbannedUser.federation.mui
				: `@${unbannedUser.username}:${this.serverName}`;

			const actualSenderMatrixUserId = isUserNativeFederated(userWhoUnbanned)
				? userWhoUnbanned.federation.mui
				: `@${userWhoUnbanned.username}:${this.serverName}`;

			// In Matrix, unban is a membership: leave event for the banned user.
			// We use kickUser (which sends a leave) to propagate the unban.
			await federationSDK.kickUser(
				roomIdSchema.parse(room.federation.mrid),
				userIdSchema.parse(actualUnbannedMatrixUserId),
				userIdSchema.parse(actualSenderMatrixUserId),
				`Unbanned by ${userWhoUnbanned.username}`,
			);

			this.logger.info({
				msg: 'User was unbanned from Matrix room (propagated as leave)',
				unbannedUsername: unbannedUser.username,
				roomId: room.federation.mrid,
				performedBy: userWhoUnbanned.username,
			});
		} catch (err) {
			this.logger.error({ msg: 'Failed to unban user from Matrix room', err });
			throw err;
		}
	}

	async banUser(room: IRoomNativeFederated, bannedUser: IUser, userWhoBanned: IUser): Promise<void> {
		try {
			const actualBannedMatrixUserId = isUserNativeFederated(bannedUser)
				? bannedUser.federation.mui
				: `@${bannedUser.username}:${this.serverName}`;

			const actualSenderMatrixUserId = isUserNativeFederated(userWhoBanned)
				? userWhoBanned.federation.mui
				: `@${userWhoBanned.username}:${this.serverName}`;

			await federationSDK.banUser(
				roomIdSchema.parse(room.federation.mrid),
				userIdSchema.parse(actualBannedMatrixUserId),
				userIdSchema.parse(actualSenderMatrixUserId),
				`Banned by ${userWhoBanned.username}`,
			);

			this.logger.info({
				msg: 'User was banned from Matrix room (propagated as kick)',
				bannedUsername: bannedUser.username,
				roomId: room.federation.mrid,
				performedBy: userWhoBanned.username,
			});
		} catch (err) {
			this.logger.error({ msg: 'Failed to ban user from Matrix room', err });
			throw err;
		}
	}

	async updateMessage(room: IRoomNativeFederated, message: IMessage): Promise<void> {
		try {
			const matrixEventId = message.federation?.eventId;
			if (!matrixEventId) {
				throw new Error(`No Matrix event ID mapping found for message ${message._id}`);
			}

			const user = await Users.findOneById(message.u._id, { projection: { _id: 1, username: 1, federation: 1, federated: 1 } });
			if (!user) {
				this.logger.error({ userId: message.u._id, msg: 'No user found for ID' });
				return;
			}

			if (isUserNativeFederated(user)) {
				this.logger.debug('Edit originated from a federated user; not re-sending to Matrix');
				return;
			}

			const userMui = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

			const parsedMessage = await toExternalMessageFormat({
				message: message.msg,
				externalRoomId: room.federation.mrid,
				homeServerDomain: this.serverName,
			});
			const eventId = await federationSDK.updateMessage(
				roomIdSchema.parse(room.federation.mrid),
				message.msg,
				parsedMessage,
				userIdSchema.parse(userMui),
				eventIdSchema.parse(matrixEventId),
			);

			this.logger.debug({ msg: 'Message updated in Matrix successfully', eventId });
		} catch (err) {
			this.logger.error({ msg: 'Failed to update message in Matrix', err });
			throw err;
		}
	}

	async updateRoomName(rid: string, displayName: string, user: IUser): Promise<void> {
		const room = await Rooms.findOneById(rid);
		if (!room || !isRoomNativeFederated(room)) {
			throw new Error(`No Matrix room mapping found for room ${rid}`);
		}

		if (isUserNativeFederated(user)) {
			this.logger.debug('Only local users can change the name of a room, ignoring action');
			return;
		}

		const userMui = `@${user.username}:${this.serverName}`;

		await federationSDK.updateRoomName(roomIdSchema.parse(room.federation.mrid), displayName, userIdSchema.parse(userMui));
	}

	async updateRoomTopic(
		room: IRoomNativeFederated,
		topic: string,
		user: Pick<IUser, '_id' | 'username' | 'federation' | 'federated'>,
	): Promise<void> {
		if (isUserNativeFederated(user)) {
			this.logger.debug('Only local users can change the topic of a room, ignoring action');
			return;
		}

		const userMui = `@${user.username}:${this.serverName}`;

		await federationSDK.setRoomTopic(roomIdSchema.parse(room.federation.mrid), userIdSchema.parse(userMui), topic);
	}

	async addUserRoleRoomScoped(
		room: IRoomNativeFederated,
		senderId: string,
		userId: string,
		role: 'moderator' | 'owner' | 'leader' | 'user',
	): Promise<void> {
		if (role === 'leader') {
			throw new Error('Leader role is not supported');
		}

		const userSender = await Users.findOneById(senderId);
		if (!userSender) {
			throw new Error(`No user found for ID ${senderId}`);
		}

		if (isUserNativeFederated(userSender)) {
			this.logger.debug('Only local users can change roles of other users in a room, ignoring action');
			return;
		}

		const senderMui = `@${userSender.username}:${this.serverName}`;

		const user = await Users.findOneById(userId);
		if (!user) {
			throw new Error(`No user found for ID ${userId}`);
		}
		const userMui = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

		let powerLevel = 0;
		if (role === 'owner') {
			powerLevel = 100;
		} else if (role === 'moderator') {
			powerLevel = 50;
		}
		await federationSDK.setPowerLevelForUser(
			roomIdSchema.parse(room.federation.mrid),
			userIdSchema.parse(senderMui),
			userIdSchema.parse(userMui),
			powerLevel,
		);
	}

	private async notifyUserTyping(rid: string, uid: IUser['_id'], isTyping: boolean) {
		if (!this.serviceEnabled || !this.processEDUTyping) {
			return;
		}

		if (!rid || !uid) {
			return;
		}
		const room = await Rooms.findOneById(rid, { projection: { _id: 1, federation: 1, federated: 1 } });
		if (!room || !isRoomNativeFederated(room)) {
			return;
		}

		const localUser = await Users.findOneById(uid, {
			projection: { _id: 1, username: 1, federation: 1, federated: 1 },
		});

		if (!localUser) {
			return;
		}

		const hasUserJoinedRoom = await Subscriptions.findOneByRoomIdAndUserId(room._id, localUser?._id, { projection: { _id: 1 } });
		if (!hasUserJoinedRoom) {
			return;
		}

		const userMui = isUserNativeFederated(localUser) ? localUser.federation.mui : `@${localUser.username}:${this.serverName}`;

		await federationSDK.sendTypingNotification(room.federation.mrid, userMui, isTyping);
	}

	async verifyMatrixIds(matrixIds: string[]): Promise<{ [key: string]: string }> {
		const results = Object.fromEntries(
			await Promise.all(
				matrixIds.map(async (matrixId): Promise<[string, string]> => {
					// Split only on the first ':' (after the leading '@') so we keep any port in the homeserver
					const separatorIndex = matrixId.indexOf(':', 1);
					if (separatorIndex === -1) {
						return [matrixId, 'UNABLE_TO_VERIFY'];
					}
					const userId = matrixId.slice(0, separatorIndex);
					const homeserverUrl = matrixId.slice(separatorIndex + 1);

					if (homeserverUrl === this.serverName) {
						const user = await Users.findOneByUsername(userId.slice(1));
						return [matrixId, user ? 'VERIFIED' : 'UNVERIFIED'];
					}

					if (!homeserverUrl) {
						return [matrixId, 'UNABLE_TO_VERIFY'];
					}
					try {
						const result = await federationSDK.queryProfileRemote<
							| {
									avatar_url: string;
									displayname: string;
							  }
							| {
									errcode: string;
									error: string;
							  }
						>({ homeserverUrl, userId: matrixId });

						if ('errcode' in result && result.errcode === 'M_NOT_FOUND') {
							return [matrixId, 'UNVERIFIED'];
						}

						return [matrixId, 'VERIFIED'];
					} catch (e) {
						return [matrixId, 'UNABLE_TO_VERIFY'];
					}
				}),
			),
		);

		return results;
	}

	async handleInvite(roomId: IRoom['_id'], userId: IUser['_id'], action: 'accept' | 'reject'): Promise<void> {
		const subscription = await Subscriptions.findInvitedSubscription(roomId, userId);
		if (!subscription) {
			throw new Error('No subscription found or user does not have permission to accept or reject this invite');
		}

		const room = await Rooms.findOneById(roomId);
		if (!room || !isRoomNativeFederated(room)) {
			throw new Error('Room not found or not federated');
		}

		const user = await Users.findOneById(userId);
		if (!user) {
			throw new Error('User not found');
		}

		if (!user.username) {
			throw new Error('User username not found');
		}

		// TODO: should use common function to get matrix user ID
		const matrixUserId = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

		if (action === 'accept') {
			await federationSDK.acceptInvite(room.federation.mrid, matrixUserId);
		}

		if (action === 'reject') {
			try {
				await federationSDK.rejectInvite(room.federation.mrid, matrixUserId);
			} catch (err) {
				if (err instanceof FederationRequestError && err.response.status === 403) {
					return Room.performUserRemoval(room, user);
				}
				this.logger.error({ msg: 'Failed to reject invite in Matrix', err });
				throw err;
			}
		}
	}

	async canUserAccessFederation(user: IUser): Promise<boolean> {
		if (!(await Authorization.hasPermission({ _id: user._id, roles: user.roles }, 'access-federation'))) {
			return false;
		}

		if (!this.validateUserDomain) {
			return true;
		}

		return (
			user.emails?.some((email) => {
				const domain = email.address.split('@')[1];
				return domain === this.serverName && email.verified;
			}) ?? false
		);
	}

	async notifyRoomRead({ room, userId, threadId }: { room: IRoomNativeFederated; userId: string; threadId?: string }): Promise<void> {
		if (!this.processEDUReceipt) {
			return;
		}

		// get last event_id for the room or thread
		const lastMessage = threadId
			? await Messages.findVisibleThreadByThreadId(threadId, {
					sort: { ts: -1 },
					projection: { federation: 1 },
				}).next()
			: await Messages.findVisibleByRoomId(room._id, { projection: { federation: 1 }, sort: { ts: -1 } }).next();

		if (!lastMessage?.federation?.eventId) {
			this.logger.warn({ msg: 'No event ID found for room, skipping read receipt', roomId: room._id });
			return;
		}

		const threadEventId = threadId
			? (await Messages.findOneById(threadId, { projection: { federation: 1 } }))?.federation?.eventId
			: undefined;

		const user = await Users.findOneById(userId);
		if (!user) {
			throw new Error('User not found');
		}

		if (!user.username) {
			throw new Error('User username not found');
		}

		// TODO: should use common function to get matrix user ID
		const matrixUserId = isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${this.serverName}`;

		await federationSDK.sendReadReceipt({
			roomId: roomIdSchema.parse(room.federation.mrid),
			eventIds: [eventIdSchema.parse(lastMessage?.federation?.eventId)],
			userId: userIdSchema.parse(matrixUserId),
			...(threadEventId && { threadId: eventIdSchema.parse(threadEventId) }),
		});
	}

	// when a user changes their username, we need to send a new event for every room the user is a member
	async updateUserName(user: IUser): Promise<void> {
		const matrixUserId = userIdSchema.parse(`@${user.username}:${this.serverName}`);

		const subs = await Subscriptions.findJoinedByUserId<Pick<ISubscription, 'rid'>>(user._id, { projection: { rid: 1 } }).toArray();

		const rooms = await Rooms.findFederatedByIds<Pick<IRoomNativeFederated, '_id' | 'federation' | 'federated'>>(
			subs.map(({ rid }) => rid),
			{ projection: { _id: 1, federation: 1, federated: 1 } },
		).toArray();

		await Promise.all(
			rooms.map(async ({ federation }) => {
				try {
					await federationSDK.updateRoomMembership({
						roomId: roomIdSchema.parse(federation.mrid),
						userId: matrixUserId,
						membership: 'join',
						content: {
							displayname: user.name || user.username,
						},
					});
				} catch (err) {
					this.logger.error({ msg: 'Failed to update username in Matrix for a room', roomId: federation.mrid, err });
				}
			}),
		);
	}

	async joinAppServiceRoom(roomAlias: string, user: IUser): Promise<boolean> {
		try {
			if (isUserNativeFederated(user)) {
				throw new Error('Federated users cannot join App Service rooms');
			}

			await federationSDK.joinAppServiceRoom(roomAlias, userIdSchema.parse(`@${user.username}:${this.serverName}`));

			return true;
		} catch (err) {
			this.logger.error({ msg: 'Failed to join App Service room', err, username: user.username, roomAlias });

			return false;
		}
	}

	async saveFederationMessage({ event, event_id: eventId }: { event: PduForType<'m.room.message'>; event_id: EventID }): Promise<void> {
		const { msgtype, body } = event.content;
		// body is typed as required, but events from untrusted homeservers may omit it
		const messageBody = String(body ?? '');

		if (!messageBody && !msgtype) {
			this.logger.debug('Received message event with empty body and no msgtype, skipping processing');
			return;
		}

		// at this point we know for sure the user already exists
		const user = await Users.findOneByUsername(event.sender);
		if (!user) {
			throw new Error(`User not found for sender: ${event.sender}`);
		}

		const room = await Rooms.findOne({ 'federation.mrid': event.room_id });
		if (!room) {
			throw new Error(`No mapped room found for room_id: ${event.room_id}`);
		}

		const serverName = federationSDK.getConfig('serverName');

		const relation = event.content['m.relates_to'];

		// SPEC: For example, an m.thread relationship type denotes that the event is part of a “thread” of messages and should be rendered as such.
		const hasRelation = relation && 'rel_type' in relation;

		const isThreadMessage = hasRelation && relation.rel_type === 'm.thread';

		const threadRootEventId = isThreadMessage && relation.event_id;

		// SPEC: Though rich replies form a relationship to another event, they do not use rel_type to create this relationship.
		// Instead, a subkey named m.in_reply_to is used to describe the reply’s relationship,
		const isRichReply = relation && !('rel_type' in relation) && 'm.in_reply_to' in relation;

		const quoteMessageEventId = isRichReply && relation['m.in_reply_to']?.event_id;

		const thread = threadRootEventId ? await getThreadMessageId(threadRootEventId) : undefined;

		const isEditedMessage = hasRelation && relation.rel_type === 'm.replace';
		if (isEditedMessage && relation.event_id && event.content['m.new_content']) {
			this.logger.debug('Received edited message from Matrix, updating existing message');
			const originalMessage = await Messages.findOneByFederationId(relation.event_id);
			if (!originalMessage) {
				this.logger.error({ event_id: relation.event_id, msg: 'Original message not found for edit' });
				return;
			}
			if (originalMessage.federation?.eventId !== relation.event_id) {
				return;
			}
			if (originalMessage.msg === event.content['m.new_content'].body) {
				this.logger.debug('No changes in message content, skipping update');
				return;
			}

			if (quoteMessageEventId) {
				const messageToReplyToUrl = await MeteorService.getMessageURLToReplyTo(room.t, room._id, originalMessage._id);
				const formatted = await toInternalQuoteMessageFormat({
					messageToReplyToUrl,
					formattedMessage: event.content.formatted_body || '',
					rawMessage: messageBody,
					homeServerDomain: serverName,
					senderExternalId: event.sender,
				});
				await Message.updateMessage(
					{
						...originalMessage,
						msg: formatted,
					},
					user,
					originalMessage,
				);
				return;
			}

			const formatted = toInternalMessageFormat({
				rawMessage: event.content['m.new_content'].body,
				formattedMessage: event.content.formatted_body || '',
				homeServerDomain: serverName,
				senderExternalId: event.sender,
			});

			await Message.updateMessage(
				{
					...originalMessage,
					msg: formatted,
				},
				user,
				originalMessage,
			);
			return;
		}

		// Media must be handled before quote replies: a rich reply is valid on any msgtype,
		// and letting the quote path win would save just the filename and drop the attachment.
		const isMediaMessage = Object.values(fileTypes).includes(msgtype as FileMessageType);
		if (isMediaMessage && 'url' in event.content) {
			const result = await handleMediaMessage(
				event.content.url,
				event.content.info,
				msgtype,
				messageBody,
				user,
				room,
				event.room_id,
				eventId,
				thread,
			);
			await Message.saveMessageFromFederation({ ...result, ts: new Date(event.origin_server_ts) });
			return;
		}

		if (quoteMessageEventId) {
			const originalMessage = await Messages.findOneByFederationId(quoteMessageEventId);
			if (!originalMessage) {
				this.logger.error({ quoteMessageEventId, msg: 'Original message not found for quote' });
				return;
			}
			const messageToReplyToUrl = await MeteorService.getMessageURLToReplyTo(room.t, room._id, originalMessage._id);
			const formatted = await toInternalQuoteMessageFormat({
				messageToReplyToUrl,
				formattedMessage: event.content.formatted_body || '',
				rawMessage: messageBody,
				homeServerDomain: serverName,
				senderExternalId: event.sender,
			});
			await Message.saveMessageFromFederation({
				fromId: user._id,
				rid: room._id,
				msg: formatted,
				federation_event_id: eventId,
				thread,
				ts: new Date(event.origin_server_ts),
			});
			return;
		}

		const formatted = toInternalMessageFormat({
			rawMessage: messageBody,
			formattedMessage: event.content.formatted_body || '',
			homeServerDomain: serverName,
			senderExternalId: event.sender,
		});

		await Message.saveMessageFromFederation({
			fromId: user._id,
			rid: room._id,
			msg: formatted,
			federation_event_id: eventId,
			thread,
			ts: new Date(event.origin_server_ts),
		});
	}

	async joinRTCSession(call: IVideoConference, user: IUser): Promise<IMatrixRTCMembership> {
		return joinRTCSession(call, user);
	}

	async leaveRTCSession(call: IVideoConference, uid: IUser['_id']): Promise<void> {
		return leaveRTCSession(call, uid);
	}

	async closeRTCMediaRoom(session: VideoConferenceFederation): Promise<void> {
		return closeRTCMediaRoom(session);
	}

	async notifyRTCSession(call: IVideoConference, caller: IUser, targets: IUser[], kind: 'ring' | 'notification'): Promise<void> {
		return notifyRTCSession(call, caller, targets, kind);
	}

	async declineRTCSession(call: IVideoConference, user: IUser): Promise<void> {
		return declineRTCSession(call, user);
	}

	async sendRTCHand(call: IVideoConference, user: IUser, raised: boolean): Promise<void> {
		return sendRTCHand(call, user, raised);
	}

	async sendRTCReaction(call: IVideoConference, user: IUser, emoji: string): Promise<void> {
		return sendRTCReaction(call, user, emoji);
	}

	async getRemoteLiveKitToken(
		call: IVideoConference,
		user: IUser,
		serverName: string,
		transport: string,
	): Promise<{ serverUrl: string; token: string }> {
		return getRemoteLiveKitToken(call, user, serverName, transport);
	}
}

function toClientSafeError(err: FederationValidationError): ClientSafeError {
	const { userId, domain } = err.details;

	switch (err.code) {
		case 'USER_NOT_FOUND':
			return new ClientSafeError(
				'error-federation-user-not-found',
				`${userId} couldn't be found on their server. Check the username and server, for example @user:server.com.`,
				{ userId, domain },
			);
		case 'CONNECTION_FAILED':
			return new ClientSafeError(
				'error-federation-connection-failed',
				`${domain} could not be reached or does not support federation. Try again later, or contact that server's administrator.`,
				{ userId, domain },
			);
		default:
			return new ClientSafeError('error-federation-policy-denied', err.userMessage, { userId, domain });
	}
}
