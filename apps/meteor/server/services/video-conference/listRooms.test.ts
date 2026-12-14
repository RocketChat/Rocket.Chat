import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IVideoConferenceRoom } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeConferenceLink } from '../../../tests/mocks/utils/conferenceLinks';

const noop = () => undefined;

let links: IVideoConferenceRoom[];
let live: { _id: string; conferenceRoomId: string }[];

const VideoConferenceRoomsMock = { findByRoomId: sinon.stub(), findOneById: sinon.stub(), findOneByUrl: sinon.stub() };
const VideoConferenceModelMock = { findActiveByConferenceRoomIds: sinon.stub(), findOneActiveByConferenceRoomId: sinon.stub() };
const broadcast = sinon.stub();

describe('VideoConfService link reads', () => {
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
		mockModel('VideoConferenceRooms', VideoConferenceRoomsMock);
		mockModel('VideoConference', VideoConferenceModelMock);
		service = new VideoConfService();
	});

	describe('VideoConfService.listRooms', () => {
		beforeEach(() => {
			links = [
				createFakeConferenceLink({ _id: 'link1', url: 'a' }),
				createFakeConferenceLink({ _id: 'link2', url: 'b' }),
				createFakeConferenceLink({ _id: 'link3', url: 'c' }),
			];
			live = [{ _id: 'call2', conferenceRoomId: 'link2' }];
			VideoConferenceRoomsMock.findByRoomId.reset();
			VideoConferenceModelMock.findActiveByConferenceRoomIds.reset();
			VideoConferenceModelMock.findOneActiveByConferenceRoomId.reset();
			VideoConferenceRoomsMock.findByRoomId.callsFake(() => ({ toArray: async () => links }));
			VideoConferenceModelMock.findActiveByConferenceRoomIds.callsFake(() => ({ toArray: async () => live }));
		});

		// A room's menu lists every link with its state; a read per link would grow with the list.
		it('asks for the live conferences once', async () => {
			await service.listRooms('room1');

			expect(VideoConferenceRoomsMock.findByRoomId.calledOnceWith('room1')).to.be.true;
			expect(VideoConferenceModelMock.findActiveByConferenceRoomIds.calledOnce).to.be.true;
			expect(VideoConferenceModelMock.findActiveByConferenceRoomIds.firstCall.args[0]).to.deep.equal(['link1', 'link2', 'link3']);
			expect(VideoConferenceModelMock.findOneActiveByConferenceRoomId.called).to.be.false;
		});

		it('ongoingCallId only for live links', async () => {
			const rooms = await service.listRooms('room1');

			expect(rooms.map(({ _id }: IVideoConferenceRoom) => _id)).to.deep.equal(['link1', 'link2', 'link3']);
			expect(rooms[1]).to.deep.equal({ ...links[1], ongoingCallId: 'call2' });
			expect(rooms[0]).to.not.have.property('ongoingCallId');
			expect(rooms[2]).to.not.have.property('ongoingCallId');
		});

		it('answers an empty list for a room without links', async () => {
			links = [];

			expect(await service.listRooms('room1')).to.deep.equal([]);
		});
	});

	describe('VideoConfService.getRoom', () => {
		beforeEach(() => {
			VideoConferenceRoomsMock.findOneById.reset();
		});

		it('answers the link by its id, or null', async () => {
			const link = createFakeConferenceLink();
			VideoConferenceRoomsMock.findOneById.withArgs('link1').resolves(link);
			VideoConferenceRoomsMock.findOneById.resolves(null);

			expect(await service.getRoom('link1')).to.equal(link);
			expect(await service.getRoom('unknown')).to.be.null;
		});
	});

	describe('VideoConfService.getRoomByUrl', () => {
		beforeEach(() => {
			VideoConferenceRoomsMock.findOneByUrl.reset();
			VideoConferenceModelMock.findOneActiveByConferenceRoomId.reset();
			VideoConferenceModelMock.findOneActiveByConferenceRoomId.resolves(null);
		});

		it('answers the link at the address', async () => {
			const link = createFakeConferenceLink();
			VideoConferenceRoomsMock.findOneByUrl.withArgs('weekly-sync').resolves(link);

			expect(await service.getRoomByUrl('weekly-sync')).to.deep.equal(link);
			expect(VideoConferenceModelMock.findOneActiveByConferenceRoomId.firstCall.args[0]).to.equal('link1');
		});

		it('adds the conference live from it', async () => {
			const link = createFakeConferenceLink();
			VideoConferenceRoomsMock.findOneByUrl.resolves(link);
			VideoConferenceModelMock.findOneActiveByConferenceRoomId.resolves({ _id: 'call1' });

			expect(await service.getRoomByUrl('weekly-sync')).to.deep.equal({ ...link, ongoingCallId: 'call1' });
		});

		it('answers null for an address no link has', async () => {
			VideoConferenceRoomsMock.findOneByUrl.resolves(null);

			expect(await service.getRoomByUrl('nowhere')).to.be.null;
			expect(VideoConferenceModelMock.findOneActiveByConferenceRoomId.called).to.be.false;
		});
	});
});
