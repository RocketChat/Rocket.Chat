import { api, LocalBroker, MediaCall, ServiceClass, Settings, VideoConf } from '@rocket.chat/core-services';
import type { IAuthorization, UserWithRoles } from '@rocket.chat/core-services';
import type { IRoom, IUser, VideoConference } from '@rocket.chat/core-typings';
import type { StreamNames } from '@rocket.chat/ddp-client';
import { mockModel } from '@rocket.chat/models/testing';

import { NotificationsModule } from './notifications.module';
import { invalidate } from './publication-user-cache';
import { Streamer } from './streamer.module';
import type { IPublication, IStreamer } from './types';

jest.mock('@rocket.chat/core-services', () => ({
	...jest.requireActual('@rocket.chat/core-services'),
	VideoConf: { validateAction: jest.fn() },
	MediaCall: { processSerializedSignal: jest.fn() },
	Settings: { get: jest.fn() },
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockReturnValue({
		error: jest.fn(),
	}),
}));

class TestStreamer extends Streamer<any> {
	static methods: Record<string, (this: unknown, eventName: string, ...args: unknown[]) => Promise<void>> = {};

	registerPublication(): void {
		// noop
	}

	registerMethod(methods: typeof TestStreamer.methods): void {
		Object.assign(TestStreamer.methods, methods);
	}

	changedPayload(): string {
		return 'payload';
	}
}

const validateAction = jest.mocked(VideoConf.validateAction);
const processSerializedSignal = jest.mocked(MediaCall.processSerializedSignal);
const subscriptionsModel = {
	countByRoomIdAndUserId: jest.fn(),
	findByRoomIdAndNotUserId: jest.fn(),
};
const usersModel = {
	findOneById: jest.fn(),
};

const roomsModel = {
	findOneById: jest.fn(),
};
const livechatRoomsModel = {
	findOneByIdAndVisitorToken: jest.fn(),
};

const { countByRoomIdAndUserId, findByRoomIdAndNotUserId } = subscriptionsModel;

const USERS = ['alice', 'bob', 'admin'];
const ROOMS: Record<string, Partial<IRoom> & { v?: { token: string } }> = {
	general: { _id: 'general', t: 'p', name: 'general' },
	town: { _id: 'town', t: 'c', name: 'town' },
	livechat: { _id: 'livechat', t: 'l', v: { token: 'visitor-token' } },
};
const ROOM_ACCESS: Record<string, string[]> = { general: ['alice'], town: ['alice', 'bob'] };
const ROOM_MEMBERS: Record<string, string[]> = { general: ['alice'], town: ['alice'] };
const PERMISSIONS: Record<string, string[]> = {
	admin: ['view-privileged-setting', 'view-l-room', 'view-canned-responses', 'manage-own-outgoing-integrations'],
};
const CALLS: Record<string, Pick<VideoConference, '_id' | 'rid' | 'discussionRid'> & { users: { _id: string }[] }> = {
	call1: { _id: 'call1', rid: 'general', users: [{ _id: 'bob' }] },
	call2: { _id: 'call2', rid: 'general', discussionRid: 'town', users: [] },
};

const idOf = (user: string | Pick<IUser, '_id'> | undefined) => (typeof user === 'string' ? user : user?._id);
const canAccess = (room: Pick<IRoom, '_id'> | undefined, user: Pick<IUser, '_id'> | undefined) =>
	!!room && !!user && !!ROOM_ACCESS[room._id]?.includes(user._id);

class AuthorizationDouble
	extends ServiceClass
	implements Pick<IAuthorization, 'canAccessRoom' | 'canReadRoom' | 'hasPermission' | 'hasAtLeastOnePermission' | 'canAccessConference'>
{
	protected name = 'authorization';

	async canAccessRoom(room?: Pick<IRoom, '_id'>, user?: Pick<IUser, '_id'>): Promise<boolean> {
		return canAccess(room, user);
	}

	async canReadRoom(room?: Pick<IRoom, '_id'>, user?: Pick<IUser, '_id'>): Promise<boolean> {
		return canAccess(room, user);
	}

	async hasPermission(user: string | UserWithRoles, permission: string): Promise<boolean> {
		return !!PERMISSIONS[idOf(user) ?? '']?.includes(permission);
	}

	async hasAtLeastOnePermission(user: string | UserWithRoles, permissions: string[]): Promise<boolean> {
		return permissions.some((permission) => PERMISSIONS[idOf(user) ?? '']?.includes(permission));
	}

	async canAccessConference(call: Pick<VideoConference, 'rid' | 'discussionRid' | 'users'>, uid?: string): Promise<boolean> {
		const user = uid ? { _id: uid } : undefined;
		return (
			call.users.some(({ _id }) => _id === uid) ||
			canAccess({ _id: call.rid }, user) ||
			(!!call.discussionRid && canAccess({ _id: call.discussionRid }, user))
		);
	}
}

describe('NotificationsModule', () => {
	beforeAll(() => {
		mockModel('Subscriptions', subscriptionsModel);
		mockModel('Users', usersModel);
	});

	let notifications: NotificationsModule;

	beforeEach(() => {
		jest.spyOn(api, 'broadcast').mockResolvedValue();
		notifications = new NotificationsModule(TestStreamer as any, 'self');
		notifications.configure();
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	describe('notify-user allowWrite', () => {
		// `isWriteAllowed` is public on the concrete Streamer class but not on the IStreamer
		// interface that `streamUser` is typed as, so cast to reach it.
		const writeAllowed = (eventName: string, ...args: unknown[]) =>
			(notifications.streamUser as unknown as Streamer<'notify-user'>).isWriteAllowed({ userId: 'userId' } as any, eventName, args);

		beforeEach(() => {
			validateAction.mockReset();
			validateAction.mockResolvedValue(true);
			processSerializedSignal.mockReset();
			processSerializedSignal.mockResolvedValue(undefined);
			countByRoomIdAndUserId.mockReset();
			findByRoomIdAndNotUserId.mockReset();
		});

		['force_logout', 'notification', 'message', 'uiInteraction', 'subscriptions-changed', 'webdav', 'banners'].forEach((event) => {
			it(`should deny a logged-in client writing "${event}" to another user's stream`, async () => {
				expect(await writeAllowed(`victim/${event}`, { foo: 'bar' })).toBe(false);
			});
		});

		it("should deny writes even to the client's own stream", async () => {
			expect(await writeAllowed(`userId/force_logout`, undefined)).toBe(false);
		});

		it('should accept "video-conference" and delegate authorization to VideoConf.validateAction', async () => {
			const result = await writeAllowed(`userId/video-conference`, {
				action: 'call-start',
				params: { callId: '123', uid: '456', rid: '789' },
			});

			expect(result).toBe(true);
			expect(validateAction).toHaveBeenCalledTimes(1);
			expect(validateAction).toHaveBeenCalledWith('call-start', 'userId', { callId: '123', uid: '456', rid: '789' });
		});

		it('should process "media-calls" signals server-side and never broadcast them', async () => {
			const signal = '{"type":"offer"}';
			const result = await writeAllowed(`userId/media-calls`, signal);

			expect(result).toBe(false);
			expect(processSerializedSignal).toHaveBeenCalledTimes(1);
			expect(processSerializedSignal).toHaveBeenCalledWith('userId', signal);
		});
	});

	describe('notify-room-users allowWrite', () => {
		const writeAllowed = (eventName: string, ...args: unknown[]) =>
			(notifications.streamRoomUsers as unknown as Streamer<'notify-room-users'>).isWriteAllowed(
				{ userId: 'attacker' } as any,
				eventName,
				args,
			);

		beforeEach(() => {
			countByRoomIdAndUserId.mockReset();
			countByRoomIdAndUserId.mockResolvedValue(1); // attacker is subscribed to the room
			findByRoomIdAndNotUserId.mockReset();
			findByRoomIdAndNotUserId.mockReturnValue({ toArray: async () => [{ u: { _id: 'victim' } }] } as any);
		});

		['force_logout', 'notification', 'message', 'uiInteraction', 'subscriptions-changed', 'webdav', 'banners'].forEach((event) => {
			it(`should deny and not relay an arbitrary "${event}" event to other room members`, async () => {
				const emitSpy = jest.spyOn(notifications.streamUser, 'emit');

				const result = await writeAllowed(`room1/${event}`, { foo: 'bar' });

				expect(result).toBe(false);
				expect(findByRoomIdAndNotUserId).not.toHaveBeenCalled();
				expect(emitSpy).not.toHaveBeenCalled();
			});
		});

		it('should not relay anything for a user not subscribed to the room', async () => {
			countByRoomIdAndUserId.mockResolvedValue(0);
			const emitSpy = jest.spyOn(notifications.streamUser, 'emit');

			const result = await writeAllowed('room1/video-conference', {
				action: 'call-start',
				params: { callId: '123', uid: 'victim', rid: 'room1' },
			});

			expect(result).toBe(false);
			expect(findByRoomIdAndNotUserId).not.toHaveBeenCalled();
			expect(emitSpy).not.toHaveBeenCalled();
		});

		['video-conference', 'userData'].forEach((event) => {
			it(`should relay "${event}" event to other room members`, async () => {
				const emitSpy = jest.spyOn(notifications.streamUser, 'emit');

				const result = await writeAllowed(`room1/${event}`, { foo: 'bar' });

				expect(result).toBe(false);
				expect(findByRoomIdAndNotUserId).toHaveBeenCalled();
				expect(emitSpy).toHaveBeenCalled();
			});
		});
	});

	describe('stream relay', () => {
		it('relays a broadcasting emit to the other processes, tagged with this origin', () => {
			const broadcast = jest.mocked(api.broadcast);

			notifications.streamCannedResponses.emit('canned-responses', { type: 'removed', _id: 'c1' });

			expect(broadcast).toHaveBeenCalledTimes(1);
			expect(broadcast).toHaveBeenCalledWith('stream', {
				stream: 'canned-responses',
				eventName: 'canned-responses',
				args: [{ type: 'removed', _id: 'c1' }],
				origin: 'self',
			});
		});

		it('relays emits on the presence stream too', () => {
			const broadcast = jest.mocked(api.broadcast);

			notifications.streamPresence.emit('uid1', ['alice', 1] as any);

			expect(broadcast).toHaveBeenCalledWith('stream', expect.objectContaining({ stream: 'user-presence', eventName: 'uid1' }));
		});

		it('does not relay an emit meant for this instance only', () => {
			const broadcast = jest.mocked(api.broadcast);

			notifications.notifyRoomInThisInstance('room1', 'user-activity', 'alice', []);

			expect(broadcast).not.toHaveBeenCalled();
		});

		it('delivers relayed events without relaying them again', () => {
			const broadcast = jest.mocked(api.broadcast);
			const emit = jest.spyOn(notifications.streamRoom, '_emit');

			notifications.deliverRelayed({ stream: 'notify-room', eventName: 'room1/user-activity', args: ['alice', []], origin: 'other' });

			expect(emit).toHaveBeenCalledWith('room1/user-activity', ['alice', []], undefined, false);
			expect(broadcast).not.toHaveBeenCalled();
		});

		it('ignores relayed events for a stream this process does not host', () => {
			expect(() => notifications.deliverRelayed({ stream: 'no-such-stream', eventName: 'x', args: [], origin: 'other' })).not.toThrow();
		});
	});

	describe('user activity', () => {
		const writeRoom = (userId: string | null, eventName: string, ...args: unknown[]) =>
			TestStreamer.methods['stream-notify-room'].call({ userId, connection: {} }, eventName, ...args);

		let emitToOne: jest.SpyInstance;

		beforeEach(() => {
			jest.mocked(Settings.get).mockResolvedValue(false);
			usersModel.findOneById.mockResolvedValue({ username: 'alice' } as any);
			emitToOne = jest.spyOn(api, 'emitToOne').mockResolvedValue();
		});

		it('reports an accepted user-activity write to one instance of each listening service', async () => {
			await writeRoom('u1', 'room1/user-activity', 'alice', ['user-typing'], {});

			expect(emitToOne).toHaveBeenCalledTimes(1);
			expect(emitToOne).toHaveBeenCalledWith('room.user-activity', { rid: 'room1', uid: 'u1', activities: ['user-typing'] });
		});

		it('does not report a write the stream rejects', async () => {
			await writeRoom('u1', 'room1/user-activity', 'mallory', ['user-typing'], {});

			expect(emitToOne).not.toHaveBeenCalled();
		});

		it('does not report activity relayed from another process', () => {
			notifications.deliverRelayed({
				stream: 'notify-room',
				eventName: 'room1/user-activity',
				args: ['alice', ['user-typing']],
				origin: 'other',
			});

			expect(emitToOne).not.toHaveBeenCalled();
		});
	});

	describe('stream read rules', () => {
		const authorization = new AuthorizationDouble();

		const publicationOf = (userId?: string) => ({ userId }) as IPublication;

		const canRead = <N extends StreamNames>(stream: IStreamer<N>, userId: string | undefined, eventName: string, ...args: unknown[]) =>
			(stream as unknown as Streamer<N>).isReadAllowed(publicationOf(userId), eventName, args);

		beforeAll(() => {
			api.setBroker(new LocalBroker());
			api.registerService(authorization);
			mockModel('Rooms', { findOneById: async (rid: string) => ROOMS[rid] ?? null });
			mockModel('VideoConference', {
				findOneById: async (callId: string, { projection }: { projection: Record<string, 1> }) => {
					const call = CALLS[callId];
					return call ? Object.fromEntries(Object.keys(projection).map((key) => [key, call[key as keyof typeof call]])) : null;
				},
			});
		});

		afterAll(async () => {
			await api.destroyService(authorization);
		});

		beforeEach(() => {
			usersModel.findOneById.mockImplementation(async (uid: string) => (USERS.includes(uid) ? { _id: uid, roles: ['user'] } : null));
			countByRoomIdAndUserId.mockImplementation(async (rid: string, uid: string) => (ROOM_MEMBERS[rid]?.includes(uid) ? 1 : 0));
		});

		afterEach(() => USERS.forEach(invalidate));

		describe('room-messages', () => {
			it('lets a user who can read the room receive its messages', async () => {
				expect(await canRead(notifications.streamRoomMessage, 'alice', 'general')).toBe(true);
			});

			it('refuses a user who cannot read the room', async () => {
				expect(await canRead(notifications.streamRoomMessage, 'bob', 'general')).toBe(false);
			});
		});

		describe('room-messages __my_messages__', () => {
			const deliver = (userId: string | undefined, rid: string) =>
				(notifications.streamRoomMessage as unknown as Streamer<'room-messages'>).isEmitAllowed(publicationOf(userId), '__my_messages__', {
					rid,
				});

			it('lets any client subscribe', async () => {
				expect(await canRead(notifications.streamRoomMessage, undefined, '__my_messages__')).toBe(true);
			});

			it('delivers a message of a room the user is in, marked as a participant room', async () => {
				expect(await deliver('alice', 'general')).toEqual({ roomParticipant: true, roomType: 'p', roomName: 'general' });
			});

			it('delivers a message of a room the user can access but is not in, marked as not a participant room', async () => {
				expect(await deliver('bob', 'town')).toEqual({ roomParticipant: false, roomType: 'c', roomName: 'town' });
			});

			it('does not deliver a message of a room the user cannot access', async () => {
				expect(await deliver('bob', 'general')).toBe(false);
			});

			it('does not deliver to a client that is not logged in', async () => {
				expect(await deliver(undefined, 'town')).toBe(false);
			});
		});

		describe('notify-user', () => {
			it('lets a user subscribe to their own stream', async () => {
				expect(await canRead(notifications.streamUser, 'alice', 'alice/notification')).toBe(true);
			});

			it("refuses a user subscribing to another user's stream", async () => {
				expect(await canRead(notifications.streamUser, 'bob', 'alice/notification')).toBe(false);
			});
		});

		describe('notify-logged', () => {
			it('lets any logged-in user subscribe', async () => {
				expect(await canRead(notifications.streamLogged, 'bob', 'roles-change')).toBe(true);
			});

			it('refuses a client that is not logged in', async () => {
				expect(await canRead(notifications.streamLogged, undefined, 'roles-change')).toBe(false);
			});

			it('lets a user with a settings permission receive private setting changes', async () => {
				expect(await canRead(notifications.streamLogged, 'admin', 'private-settings-changed')).toBe(true);
			});

			it('refuses private setting changes to a user without a settings permission', async () => {
				expect(await canRead(notifications.streamLogged, 'bob', 'private-settings-changed')).toBe(false);
			});
		});

		describe('notify-room', () => {
			it('lets a user who can access the room subscribe', async () => {
				expect(await canRead(notifications.streamRoom, 'alice', 'general/user-activity')).toBe(true);
			});

			it('refuses a user who cannot access the room', async () => {
				expect(await canRead(notifications.streamRoom, 'bob', 'general/user-activity')).toBe(false);
			});

			it('lets a livechat visitor subscribe with the token of the room', async () => {
				expect(await canRead(notifications.streamRoom, undefined, 'livechat/user-activity', { token: 'visitor-token' })).toBe(true);
			});

			it('refuses a livechat visitor with another token', async () => {
				expect(await canRead(notifications.streamRoom, undefined, 'livechat/user-activity', { token: 'other-token' })).toBe(false);
			});
		});

		describe('room-data', () => {
			it('lets a user who can access the room subscribe', async () => {
				expect(await canRead(notifications.streamRoomData, 'alice', 'general')).toBe(true);
			});

			it('refuses a user who cannot access the room', async () => {
				expect(await canRead(notifications.streamRoomData, 'bob', 'general')).toBe(false);
			});
		});

		describe('livechat-room', () => {
			it('lets the visitor of the room subscribe with its token', async () => {
				expect(await canRead(notifications.streamLivechatRoom, undefined, 'livechat', { visitorToken: 'visitor-token' })).toBe(true);
			});

			it('refuses a visitor with another token', async () => {
				expect(await canRead(notifications.streamLivechatRoom, undefined, 'livechat', { visitorToken: 'other-token' })).toBe(false);
			});
		});

		describe('livechat-inquiry-queue-observer', () => {
			it('lets a user with view-l-room subscribe', async () => {
				expect(await canRead(notifications.streamLivechatQueueData, 'admin', 'public')).toBe(true);
			});

			it('refuses a user without view-l-room', async () => {
				expect(await canRead(notifications.streamLivechatQueueData, 'bob', 'public')).toBe(false);
			});
		});

		describe('integrationHistory', () => {
			it('lets a user who can manage outgoing integrations subscribe', async () => {
				expect(await canRead(notifications.streamIntegrationHistory, 'admin', 'integration1')).toBe(true);
			});

			it('refuses a user who cannot manage outgoing integrations', async () => {
				expect(await canRead(notifications.streamIntegrationHistory, 'bob', 'integration1')).toBe(false);
			});
		});

		describe('canned-responses', () => {
			it('lets a user with view-canned-responses subscribe while canned responses are on', async () => {
				jest.mocked(Settings.get).mockResolvedValue(true);

				expect(await canRead(notifications.streamCannedResponses, 'admin', 'canned-responses')).toBe(true);
			});

			it('refuses a user without view-canned-responses', async () => {
				jest.mocked(Settings.get).mockResolvedValue(true);

				expect(await canRead(notifications.streamCannedResponses, 'bob', 'canned-responses')).toBe(false);
			});

			it('refuses everyone while canned responses are off', async () => {
				jest.mocked(Settings.get).mockResolvedValue(false);

				expect(await canRead(notifications.streamCannedResponses, 'admin', 'canned-responses')).toBe(false);
			});
		});

		describe('video-conference', () => {
			it('lets a member of the call subscribe', async () => {
				expect(await canRead(notifications.streamVideoConference, 'bob', 'call1/updated')).toBe(true);
			});

			it('lets a user who can access the call discussion subscribe', async () => {
				expect(await canRead(notifications.streamVideoConference, 'bob', 'call2/updated')).toBe(true);
			});

			it('refuses a user who is not in the call and cannot access its room', async () => {
				expect(await canRead(notifications.streamVideoConference, 'admin', 'call1/updated')).toBe(false);
			});

			it('refuses a call that does not exist', async () => {
				expect(await canRead(notifications.streamVideoConference, 'bob', 'missing/updated')).toBe(false);
			});

			it('delivers each event only to a subscriber who can still follow the call', async () => {
				const deliver = (userId: string, eventName: string) =>
					(notifications.streamVideoConference as unknown as Streamer<'video-conference'>).isEmitAllowed(publicationOf(userId), eventName, {
						uid: 'carol',
						emoji: '🎉',
						reactionId: 'r1',
					});

				expect(await deliver('bob', 'call1/reaction')).toBe(true);
				expect(await deliver('admin', 'call1/reaction')).toBe(false);
			});
		});

		describe('user-presence', () => {
			it('lets any logged-in user subscribe', async () => {
				expect(await canRead(notifications.streamPresence, 'bob', 'alice')).toBe(true);
			});

			it('refuses a client that is not logged in', async () => {
				expect(await canRead(notifications.streamPresence, undefined, 'alice')).toBe(false);
			});
		});
	});

	describe('Livechat visitor access to notify-room', () => {
		const visitorScope = { userId: null, connection: {} } as any;
		const streamRoom = () => notifications.streamRoom as unknown as Streamer<'notify-room'>;

		beforeAll(() => {
			mockModel('Rooms', roomsModel);
			mockModel('LivechatRooms', livechatRoomsModel);
		});

		beforeEach(() => {
			roomsModel.findOneById.mockReset();
			livechatRoomsModel.findOneByIdAndVisitorToken.mockReset();
		});

		describe('allowRead', () => {
			const canRead = (extraData: unknown) => streamRoom().isReadAllowed(visitorScope, 'room1/user-activity', [extraData]);

			it('lets the visitor holding the room token read it with a single room lookup', async () => {
				roomsModel.findOneById.mockResolvedValue({ _id: 'room1', t: 'l', v: { token: 'visitor-token' } });

				await expect(canRead({ token: 'visitor-token' })).resolves.toBe(true);
				expect(roomsModel.findOneById).toHaveBeenCalledTimes(1);
				expect(livechatRoomsModel.findOneByIdAndVisitorToken).not.toHaveBeenCalled();
			});

			it('denies a token that belongs to another visitor', async () => {
				roomsModel.findOneById.mockResolvedValue({ _id: 'room1', t: 'l', v: { token: 'visitor-token' } });

				await expect(canRead({ token: 'other-token' })).resolves.toBe(false);
			});

			it('denies access when a Livechat room has no visitor data', async () => {
				roomsModel.findOneById.mockResolvedValue({ _id: 'room1', t: 'l' });

				await expect(canRead({ token: 'visitor-token' })).resolves.toBe(false);
			});

			it('denies a visitor token on a room that is not a Livechat room', async () => {
				roomsModel.findOneById.mockResolvedValue({ _id: 'room1', t: 'c', v: { token: 'visitor-token' } });

				await expect(canRead({ token: 'visitor-token' })).resolves.toBe(false);
			});

			it('denies a room that does not exist', async () => {
				roomsModel.findOneById.mockResolvedValue(null);

				await expect(canRead({ token: 'visitor-token' })).resolves.toBe(false);
			});
		});

		describe('user-activity allowWrite', () => {
			const canWrite = (extraData: unknown) =>
				streamRoom().isWriteAllowed(visitorScope, 'room1/user-activity', ['Visitor', ['user-typing'], extraData]);

			it('accepts activity from the visitor whose token owns the Livechat room', async () => {
				livechatRoomsModel.findOneByIdAndVisitorToken.mockResolvedValue({ _id: 'room1' });

				await expect(canWrite({ token: 'visitor-token' })).resolves.toBe(true);
				expect(livechatRoomsModel.findOneByIdAndVisitorToken).toHaveBeenCalledWith('room1', 'visitor-token', { _id: 1 });
				expect(roomsModel.findOneById).not.toHaveBeenCalled();
			});

			it('rejects activity when no Livechat room matches the room and token', async () => {
				livechatRoomsModel.findOneByIdAndVisitorToken.mockResolvedValue(null);

				await expect(canWrite({ token: 'other-token' })).resolves.toBe(false);
			});

			it('rejects a token that is not a string without querying', async () => {
				await expect(canWrite({ token: { $ne: null } })).resolves.toBe(false);
				expect(livechatRoomsModel.findOneByIdAndVisitorToken).not.toHaveBeenCalled();
				expect(roomsModel.findOneById).not.toHaveBeenCalled();
			});
		});
	});
});
