import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const noop = () => undefined;

const VideoConferenceRoomsMock = { removeById: sinon.stub() };
const VideoConferenceModelMock = { findOneById: sinon.stub(), updateOneById: sinon.stub(), setEndedById: sinon.stub() };
const broadcast = sinon.stub();

describe('VideoConfService.deleteRoom', () => {
	let VideoConfService: typeof import('./service').VideoConfService;
	let service: any;

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: {
				api: { broadcast },
				ServiceClassInternal: class {
					onEvent = noop;
				},
				Message: { saveSystemMessage: sinon.stub().resolves() },
				Room: { addUserToRoom: sinon.stub().resolves() },
			},
		});
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					error = noop;

					warn = noop;

					info = noop;

					debug = noop;
				},
			},
		});
		mock.module('@rocket.chat/random', { exports: { Random: { id: () => 'randomId' } } });
		mock.module('@rocket.chat/tools', { exports: { wrapExceptions: (fn: () => unknown) => fn() } });
		mock.module('../../../definition/IRoomTypeConfig', { exports: { RoomMemberActions: {} } });
		mock.module('../../../lib/videoConference/chatAccess', { exports: { resolveChatAccessMode: noop } });
		mock.module('../../database/readSecondaryPreferred', { exports: { readSecondaryPreferred: noop } });
		mock.module('../../database/utils', { exports: { db: {} } });
		mock.module('../../lib/authorization/canAccessRoom', { exports: { canAccessRoomIdAsync: async () => true } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasAtLeastOnePermissionAsync: async () => true } });
		mock.module('../../lib/callbacks', { exports: { callbacks: { runAsync: noop, run: noop } } });
		mock.module('../../lib/i18n', { exports: { i18n: { t: (s: string) => s } } });
		mock.module('../../lib/isRoomCompatibleWithVideoConfRinging', { exports: { isRoomCompatibleWithVideoConfRinging: () => true } });
		mock.module('../../lib/media/assets', { exports: { RocketChatAssets: { getURL: () => '' } } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage: async () => ({ _id: 'msg1' }) } });
		mock.module('../../lib/messaging/threads/functions', { exports: { follow: async () => undefined } });
		mock.module('../../lib/metrics/lib/metrics', {
			exports: { metrics: { notificationsSent: { inc: noop }, notificationsSentTotal: { inc: noop } } },
		});
		mock.module('../../lib/notifications/push/push', { exports: { Push: { send: async () => undefined } } });
		mock.module('../../lib/notifications/push-config/lib/PushNotification', { exports: { default: { getNotificationId: () => 'notif' } } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnMessageChange: async () => undefined } });
		mock.module('../../lib/rooms/createRoom', { exports: { createRoom: async () => ({ _id: 'room1' }) } });
		mock.module('../../lib/rooms/roomCoordinator', {
			exports: {
				roomCoordinator: { getRoomDirectives: () => ({ allowMemberAction: async () => true, getDiscussionType: () => 'p' }) },
			},
		});
		mock.module('../../lib/statistics/functions/updateStatsCounter', { exports: { updateCounter: noop } });
		mock.module('../../lib/utils/getURL', { exports: { getWorkspaceURL: () => '' } });
		mock.module('../../lib/utils/getUserAvatarURL', { exports: { getUserAvatarURL: () => '' } });
		mock.module('../../lib/utils/lib/getUserPreference', { exports: { getUserPreference: async () => false } });
		mock.module('../../lib/videoConfProviders', {
			exports: {
				videoConfProviders: {
					hasAnyProvider: () => true,
					getActiveProvider: () => 'livekit',
					isProviderAvailable: () => false,
					getProviderCapabilities: noop,
					getProviderAppId: noop,
					getProviderList: () => [],
				},
			},
		});
		mock.module('../../lib/videoConfTypes', { exports: { videoConfTypes: { isCallManagedByApp: () => false, getTypeForRoom: noop } } });
		mock.module('../../meteor-methods/rooms/addUsersToRoom', { exports: { addUsersToRoomMethod: async () => undefined } });
		mock.module('../../settings', { exports: { settings: { get: noop } } });
		({ VideoConfService } = await import('./service'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		for (const stub of [VideoConferenceRoomsMock.removeById, ...Object.values(VideoConferenceModelMock), broadcast]) {
			stub.reset();
		}
		mockModel('VideoConferenceRooms', VideoConferenceRoomsMock);
		mockModel('VideoConference', VideoConferenceModelMock);
		service = new VideoConfService();

		broadcast.resolves();
		VideoConferenceRoomsMock.removeById.resolves({ deletedCount: 1 });
	});

	it('removes only that link', async () => {
		await service.deleteRoom('link1');

		expect(VideoConferenceRoomsMock.removeById.calledOnceWith('link1')).to.be.true;
	});

	it('refuses an unknown link', async () => {
		VideoConferenceRoomsMock.removeById.resolves({ deletedCount: 0 });

		await expect(service.deleteRoom('link1')).to.be.rejectedWith('error-invalid-conference-room');
	});

	// The conference live from the link keeps running under the address it was started with.
	it('leaves a live conference alone and broadcasts nothing', async () => {
		await service.deleteRoom('link1');

		expect(VideoConferenceModelMock.findOneById.called).to.be.false;
		expect(VideoConferenceModelMock.updateOneById.called).to.be.false;
		expect(VideoConferenceModelMock.setEndedById.called).to.be.false;
		expect(broadcast.called).to.be.false;
	});
});
