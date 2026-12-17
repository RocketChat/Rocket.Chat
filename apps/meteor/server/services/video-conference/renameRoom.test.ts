import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeConferenceLink } from '../../../tests/mocks/utils/conferenceLinks';

const noop = () => undefined;

const VideoConferenceRoomsMock = { setTitleById: sinon.stub() };
const VideoConferenceModelMock = {
	findOneById: sinon.stub(),
	setTitleById: sinon.stub(),
	updateOneById: sinon.stub(),
};
const MessagesMock = { setBlocksById: sinon.stub() };
const broadcast = sinon.stub();

describe('VideoConfService.renameRoom', () => {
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
		for (const stub of [
			...Object.values(VideoConferenceRoomsMock),
			...Object.values(VideoConferenceModelMock),
			MessagesMock.setBlocksById,
			broadcast,
		]) {
			stub.reset();
		}
		mockModel('VideoConferenceRooms', VideoConferenceRoomsMock);
		mockModel('VideoConference', VideoConferenceModelMock);
		mockModel('Messages', MessagesMock);
		service = new VideoConfService();

		broadcast.resolves();
		VideoConferenceRoomsMock.setTitleById.callsFake(async (_id: string, title: string) => createFakeConferenceLink({ _id, title }));
	});

	// The address is what people shared; a rename must not break it.
	it('renames and keeps the address', async () => {
		const link = await service.renameRoom('link1', '  Daily standup  ');

		expect(VideoConferenceRoomsMock.setTitleById.calledOnceWith('link1', 'Daily standup')).to.be.true;
		expect(link).to.include({ title: 'Daily standup', url: 'weekly-sync' });
	});

	it('refuses an unknown link', async () => {
		VideoConferenceRoomsMock.setTitleById.resolves(null);

		await expect(service.renameRoom('link1', 'Daily standup')).to.be.rejectedWith('error-invalid-conference-room');
	});

	// A conference live from the link keeps its own title and address: the people in it are not renamed under.
	it('does not touch conferences', async () => {
		await service.renameRoom('link1', 'Daily standup');

		expect(VideoConferenceModelMock.findOneById.called).to.be.false;
		expect(VideoConferenceModelMock.setTitleById.called).to.be.false;
		expect(VideoConferenceModelMock.updateOneById.called).to.be.false;
		expect(MessagesMock.setBlocksById.called).to.be.false;
		expect(broadcast.called).to.be.false;
	});
});
