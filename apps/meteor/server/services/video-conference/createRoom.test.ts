import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createDuplicateKeyError, createFakeConferenceLink } from '../../../tests/mocks/utils/conferenceLinks';

const noop = () => undefined;

const VideoConferenceRoomsMock = {
	create: sinon.stub(),
	findOneById: sinon.stub(),
};
const RoomsMock = { findOneById: sinon.stub() };
const UsersMock = { findOneById: sinon.stub() };
const hasAnyProvider = sinon.stub();
const getProviderCapabilities = sinon.stub();
const generateConferenceLinkAddress = sinon.stub();
const broadcast = sinon.stub();

describe('VideoConfService.createRoom', () => {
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
					hasAnyProvider,
					getActiveProvider: () => 'livekit',
					isProviderAvailable: () => false,
					getProviderCapabilities,
					getProviderAppId: noop,
					getProviderList: () => [],
				},
			},
		});
		mock.module('../../lib/videoConfTypes', { exports: { videoConfTypes: { isCallManagedByApp: () => false, getTypeForRoom: noop } } });
		mock.module('../../lib/videoConference/generateConferenceLinkAddress', { exports: { generateConferenceLinkAddress } });
		mock.module('../../meteor-methods/rooms/addUsersToRoom', { exports: { addUsersToRoomMethod: async () => undefined } });
		mock.module('../../settings', { exports: { settings: { get: noop } } });
		({ VideoConfService } = await import('./service'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		for (const stub of [
			VideoConferenceRoomsMock.create,
			VideoConferenceRoomsMock.findOneById,
			RoomsMock.findOneById,
			UsersMock.findOneById,
			hasAnyProvider,
			getProviderCapabilities,
			generateConferenceLinkAddress,
			broadcast,
		]) {
			stub.reset();
		}
		mockModel('VideoConferenceRooms', VideoConferenceRoomsMock);
		mockModel('Rooms', RoomsMock);
		mockModel('Users', UsersMock);
		service = new VideoConfService();

		hasAnyProvider.returns(true);
		getProviderCapabilities.returns({ embedded: true });
		broadcast.resolves();
		RoomsMock.findOneById.resolves({ _id: 'room1', t: 'p' });
		UsersMock.findOneById.resolves({ _id: 'creator', name: 'Creator User', username: 'creator.user' });
		generateConferenceLinkAddress.returns('other-address');
		generateConferenceLinkAddress.onFirstCall().returns('weekly-sync');
		VideoConferenceRoomsMock.create.resolves('link1');
		VideoConferenceRoomsMock.findOneById.callsFake(async (_id: string) => createFakeConferenceLink({ _id }));
	});

	it('stores the link', async () => {
		const link = await service.createRoom('creator', 'room1', '  Weekly sync  ');

		expect(VideoConferenceRoomsMock.create.firstCall.args[0]).to.deep.equal({
			rid: 'room1',
			providerName: 'livekit',
			title: 'Weekly sync',
			url: 'weekly-sync',
			createdBy: { _id: 'creator', name: 'Creator User', username: 'creator.user' },
		});
		expect(link).to.deep.equal(createFakeConferenceLink());
	});

	// Links open in the call window, so a provider that hands calls off to a page of its own cannot serve one.
	it('refuses a provider that is not embedded', async () => {
		getProviderCapabilities.returns(undefined);
		service.getProviderManager = async () => ({ isFullyConfigured: async () => true });

		await expect(service.createRoom('creator', 'room1', 'Weekly sync')).to.be.rejectedWith('error-video-conf-links-not-supported');
		expect(VideoConferenceRoomsMock.create.called).to.be.false;
	});

	it('surfaces the availability error', async () => {
		hasAnyProvider.returns(false);

		await expect(service.createRoom('creator', 'room1', 'Weekly sync')).to.be.rejectedWith('no-videoconf-provider-app');
	});

	it('refuses a room that does not exist', async () => {
		RoomsMock.findOneById.resolves(null);

		await expect(service.createRoom('creator', 'room1', 'Weekly sync')).to.be.rejectedWith('invalid-room');
	});

	it('refuses a livechat room', async () => {
		RoomsMock.findOneById.resolves({ _id: 'room1', t: 'l' });

		await expect(service.createRoom('creator', 'room1', 'Weekly sync')).to.be.rejectedWith('error-video-conf-links-not-supported');
		expect(VideoConferenceRoomsMock.create.called).to.be.false;
	});

	// A drawn address can already belong to another link; the unique index rejects it and the link draws again.
	it('draws another address after a duplicate key', async () => {
		VideoConferenceRoomsMock.create.onFirstCall().rejects(createDuplicateKeyError());
		VideoConferenceRoomsMock.create.onSecondCall().resolves('link2');

		const link = await service.createRoom('creator', 'room1', 'Weekly sync');

		expect(VideoConferenceRoomsMock.create.callCount).to.equal(2);
		expect(VideoConferenceRoomsMock.create.secondCall.args[0]).to.include({ url: 'other-address' });
		expect(link._id).to.equal('link2');
	});

	it('gives up after the bound', async () => {
		VideoConferenceRoomsMock.create.rejects(createDuplicateKeyError());

		await expect(service.createRoom('creator', 'room1', 'Weekly sync')).to.be.rejectedWith('E11000');
		expect(VideoConferenceRoomsMock.create.callCount).to.equal(3);
	});

	it('lets any other error out at once', async () => {
		VideoConferenceRoomsMock.create.rejects(new Error('boom'));

		await expect(service.createRoom('creator', 'room1', 'Weekly sync')).to.be.rejectedWith('boom');
		expect(VideoConferenceRoomsMock.create.callCount).to.equal(1);
	});

	it('broadcasts nothing', async () => {
		await service.createRoom('creator', 'room1', 'Weekly sync');

		expect(broadcast.called).to.be.false;
	});
});
