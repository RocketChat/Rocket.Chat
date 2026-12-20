import { mock } from 'node:test';

import type {
	IGroupVideoConference,
	IDirectVideoConference,
	IVideoConferenceUser,
	VideoConference,
	VideoConferenceCapabilities,
} from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { mockModel, type ModelName } from '@rocket.chat/models/testing';
import sinon from 'sinon';

/**
 * What `videoConfProviders.getProviderCapabilities` answers, for every service loaded through this harness.
 *
 * The service gates most of its join-side lifecycle on the provider being embedded, so a spec has to be able to
 * play both kinds. The stub reads this holder at call time: a spec flips `current` in a `beforeEach` (and back
 * in an `afterEach`, since the loaded module is shared across files) rather than re-loading the service.
 * `undefined` — no capabilities — is the default, and is what a non-embedded provider looks like.
 */
export const providerCapabilities: { current: VideoConferenceCapabilities | undefined } = { current: undefined };

// The stubs below never vary between specs in this directory — they satisfy imports the service file needs
// at load time but that no test here actually exercises. Kept in one place so a new spec doesn't have to
// re-list all ~25 of them just to get the module to load; only the modules a spec actually cares about
// (`@rocket.chat/models`, `@rocket.chat/core-services`, and anything else under test) are assembled by the
// spec itself.
/**
 * Settings the service reads, per test. Mutable so a spec can turn one on without rebuilding the module — the
 * same shape `providerCapabilities` uses for provider capabilities.
 */
export const settingValues: Record<string, unknown> = {};

export const commonServiceStubs = {
	'@rocket.chat/apps': { Apps: {} },
	// Every level, not just `error`: a missing one throws where the service only meant to say something, and the
	// service catches around its logging — so the failure surfaces as the work silently not happening.
	'@rocket.chat/logger': {
		Logger: class {
			error() {
				/* no-op */
			}

			warn() {
				/* no-op */
			}

			info() {
				/* no-op */
			}

			debug() {
				/* no-op */
			}
		},
	},
	'@rocket.chat/federation-matrix': { MATRIXRTC_ROOM_CALL_SLOT_ID: 'm.call#ROOM' },
	'@rocket.chat/random': { Random: { id: () => 'randomId' } },
	'@rocket.chat/tools': { wrapExceptions: (fn: () => unknown) => fn() },
	'../../../definition/IRoomTypeConfig': { RoomMemberActions: {} },
	'../../../lib/videoConference/chatAccess': { resolveChatAccessMode: () => undefined },
	'../../database/readSecondaryPreferred': { readSecondaryPreferred: () => undefined },
	'../../database/utils': { db: {} },
	'../../lib/authorization/canAccessRoom': { canAccessRoomIdAsync: async () => true },
	'../../lib/authorization/hasPermission': { hasAtLeastOnePermissionAsync: async () => true },
	'../../lib/callbacks': { callbacks: { runAsync: () => undefined, run: () => undefined } },
	'../../lib/i18n': { i18n: { t: (s: string) => s } },
	'../../lib/isRoomCompatibleWithVideoConfRinging': { isRoomCompatibleWithVideoConfRinging: () => true },
	'../../lib/media/assets': { RocketChatAssets: { getURL: () => '' } },
	'../../lib/messages/sendMessage': { sendMessage: async () => ({ _id: 'msg1' }) },
	// Loaded for real this would drag in `server/settings` (top-level await), which tsx-in-CJS cannot transform.
	'../../lib/messaging/threads/functions': { follow: async () => undefined },
	'../../lib/metrics/lib/metrics': {
		metrics: { notificationsSent: { inc: () => undefined }, notificationsSentTotal: { inc: () => undefined } },
	},
	'../../lib/notifications/push/push': { Push: { send: async () => undefined } },
	'../../lib/notifications/push-config/lib/PushNotification': { default: { getNotificationId: () => 'notif' } },
	'../../lib/notifyListener': { notifyOnMessageChange: async () => undefined },
	'../../lib/rooms/createRoom': { createRoom: async () => ({ _id: 'room1' }) },
	'../../lib/rooms/roomCoordinator': {
		roomCoordinator: { getRoomDirectives: () => ({ allowMemberAction: async () => true, getDiscussionType: () => 'p' }) },
	},
	'../../lib/statistics/functions/updateStatsCounter': { updateCounter: () => undefined },
	'../../lib/utils/getURL': { getWorkspaceURL: () => '' },
	'../../lib/utils/getUserAvatarURL': { getUserAvatarURL: () => '' },
	'../../lib/utils/lib/getUserPreference': { getUserPreference: async () => false },
	'../../lib/videoConfProviders': {
		videoConfProviders: {
			hasAnyProvider: () => false,
			getActiveProvider: () => undefined,
			isProviderAvailable: () => false,
			getProviderCapabilities: () => providerCapabilities.current,
			getProviderAppId: () => undefined,
			getProviderList: () => [],
		},
	},
	'../../lib/videoConfTypes': { videoConfTypes: { isCallManagedByApp: () => false, getTypeForRoom: () => ({}) } },
	'../../meteor-methods/rooms/addUsersToRoom': { addUsersToRoomMethod: async () => undefined },
	'../../settings': { settings: { get: (key: string) => settingValues[key] } },
};

export const appsWithProviderManager = (manager: object) => ({
	Apps: { self: { isLoaded: () => true, getManager: () => ({ getVideoConfProviderManager: () => manager }) } },
});

export const availableProviders = {
	videoConfProviders: { ...commonServiceStubs['../../lib/videoConfProviders'].videoConfProviders, isProviderAvailable: () => true },
};

export const appManagedCalls = { videoConfTypes: { isCallManagedByApp: () => true, getTypeForRoom: () => ({}) } };

/**
 * Loads the service with the stubs a spec actually cares about, and the inert ones filled in.
 *
 * Every spec here needs the same three things beyond `commonServiceStubs`: a `broadcast` it can read, the
 * do-nothing `ServiceClassInternal`/`Message`/`Room` the service calls into, and a `@rocket.chat/models` map with
 * only the collections that spec exercises. Nine copies of that arrangement is nine places to update when the
 * service reaches for one more module.
 *
 * @param broadcast the stub to observe `api.broadcast` through.
 * @param models the `@rocket.chat/models` collections this spec stubs; the rest default to inert. They are registered
 * each time the service is constructed, because the model registry is shared by every spec file in the run.
 * @param services the `@rocket.chat/core-services` services this spec stubs, beside the inert ones.
 * @param overrides any other module to replace — where a spec is testing something `commonServiceStubs` fakes.
 */
export const createService = ({
	broadcast = sinon.stub().resolves(),
	models = {},
	services = {},
	overrides = {},
}: {
	broadcast?: sinon.SinonStub;
	models?: Partial<Record<ModelName, object>>;
	services?: Record<string, unknown>;
	overrides?: Record<string, Record<string, unknown>>;
} = {}) => {
	const stubs: Record<string, Record<string, unknown>> = {
		...commonServiceStubs,
		'@rocket.chat/core-services': {
			api: { broadcast },
			ServiceClassInternal: class {
				onEvent() {
					/* no-op */
				}
			},
			Message: { saveSystemMessage: sinon.stub().resolves() },
			Room: { addUserToRoom: sinon.stub().resolves() },
			FederationMatrix: {
				joinRTCSession: sinon.stub().resolves(),
				leaveRTCSession: sinon.stub().resolves(),
				closeRTCMediaRoom: sinon.stub().resolves(),
			},
			...services,
		},
		...overrides,
	};
	for (const [specifier, exports] of Object.entries(stubs)) {
		mock.module(specifier, { exports });
	}
	delete require.cache[require.resolve('./service')];
	// oxlint-disable-next-line @typescript-eslint/no-require-imports
	const { VideoConfService } = require('./service') as typeof import('./service');
	mock.restoreAll();

	const doubles: Partial<Record<ModelName, object>> = {
		Users: { findOneById: sinon.stub().resolves(null) },
		Rooms: { findOneById: sinon.stub().resolves(null) },
		Messages: { setBlocksById: sinon.stub().resolves() },
		Subscriptions: {
			findByRoomId: sinon.stub().returns({ toArray: sinon.stub().resolves([]) }),
			countByRoomIdAndUserId: sinon.stub().resolves(1),
		},
		MatrixRTCMemberships: { findLocalByCallId: sinon.stub().returns({ toArray: sinon.stub().resolves([]) }) },
		...models,
	};

	return class extends VideoConfService {
		constructor() {
			(Object.entries(doubles) as [ModelName, object][]).forEach(([name, double]) => mockModel(name, double));
			super();
		}
	} as new () => any;
};

/**
 * The model's conditional writes, played against a spec's fixture through its own unconditional ones, so what a spec
 * already observes of a join or an ending stays where it looks.
 */
export const conditionalWritesOn = (model: {
	findOneById: (callId: string) => Promise<VideoConference | null | undefined>;
	setUserJoinedById?: (...args: any[]) => Promise<unknown>;
	setDataById?: (...args: any[]) => Promise<unknown>;
}) => ({
	setUserJoinedInOngoingCallById: sinon.stub().callsFake(async (callId: string, ...rest: unknown[]) => {
		const call = await model.findOneById(callId);
		if (!call || call.endedAt) {
			return false;
		}
		await model.setUserJoinedById?.(callId, ...rest);
		return true;
	}),
	setEndedIfEmptyById: sinon.stub().callsFake(async (callId: string, endedAt = new Date(), leftBefore?: Date) => {
		const call = await model.findOneById(callId);
		if (
			!call ||
			call.endedAt ||
			call.users.some(({ joined, leftAt }) => (joined !== false && !leftAt) || (leftBefore && leftAt && leftAt > leftBefore))
		) {
			return false;
		}
		await model.setDataById?.(callId, { endedAt, status: VideoConferenceStatus.ENDED });
		return true;
	}),
});

/**
 * Bare `sinon.stub()`s live outside sinon's default sandbox, so `sinon.resetHistory()` is a no-op for them —
 * each has to be reset by hand or a test would silently read the previous test's calls.
 */
export const resetAll = (...stubs: sinon.SinonStub[]): void => stubs.forEach((stub) => stub.resetHistory());

/**
 * A read of the fixture, as the database would answer it: a *copy*.
 *
 * `findOneById` is hit more than once per flow, with different projections, and the mutating model stubs write
 * into the canonical record. Handing out the live object would let a later write retroactively change what an
 * earlier read shows — which is exactly the staleness some of these flows depend on.
 */
export const cloneFixture = (call: VideoConference): VideoConference => ({
	...call,
	users: call.users.map((user) => ({ ...user })),
	messages: { ...call.messages },
});

/**
 * Who actually got rung: the `ring` notifications `notifyUser` sends via
 * `api.broadcast('user.video-conference', { userId, action, params })`, which is the only observable trace.
 */
export const ringedUserIds = (broadcast: sinon.SinonStub): string[] =>
	broadcast.args
		.filter(([channel, payload]) => channel === 'user.video-conference' && (payload as { action: string }).action === 'ring')
		.map(([, payload]) => (payload as { userId: string }).userId);

export const createdBy = { _id: 'creator', username: 'creator.user', name: 'Creator User' };

// A member's shape as it lives in `users[]`: someone who joined and is still in the call, unless overridden.
export const buildMember = (overrides: Partial<IVideoConferenceUser> & Pick<IVideoConferenceUser, '_id'>): IVideoConferenceUser => ({
	username: `${overrides._id}.user`,
	name: overrides._id,
	avatarETag: null,
	ts: new Date('2026-01-01T00:00:00.000Z'),
	joined: true,
	joinedAt: new Date('2026-01-01T00:00:00.000Z'),
	...overrides,
});

export const buildGroupCall = (users: IVideoConferenceUser[], overrides: Partial<IGroupVideoConference> = {}): IGroupVideoConference => ({
	_id: 'call1',
	type: 'videoconference',
	rid: 'room1',
	status: VideoConferenceStatus.STARTED,
	title: 'Sprint planning',
	anonymousUsers: 0,
	providerName: 'test',
	createdAt: new Date('2026-01-01T00:00:00.000Z'),
	_updatedAt: new Date('2026-01-01T00:00:00.000Z'),
	createdBy,
	messages: {},
	users,
	...overrides,
});

export const buildDirectCall = (
	users: IVideoConferenceUser[],
	overrides: Partial<IDirectVideoConference> = {},
): IDirectVideoConference => ({
	_id: 'call1',
	type: 'direct',
	rid: 'room1',
	status: VideoConferenceStatus.STARTED,
	providerName: 'test',
	createdAt: new Date('2026-01-01T00:00:00.000Z'),
	_updatedAt: new Date('2026-01-01T00:00:00.000Z'),
	createdBy,
	messages: {},
	users,
	...overrides,
});
