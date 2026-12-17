import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IRoom } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { conferenceLinkCreator, createDuplicateKeyError, createFakeConferenceLink } from '../../../tests/mocks/utils/conferenceLinks';

const noop = () => undefined;

const VideoConferenceModelMock = {
	createGroup: sinon.stub(),
	createDirect: sinon.stub(),
	findOneById: sinon.stub(),
	setMessageById: sinon.stub(),
	findOneActiveByConferenceRoomId: sinon.stub(),
};
const VideoConferenceRoomsMock = { findOneById: sinon.stub() };
const RoomsMock = { findOneById: sinon.stub() };
const UsersMock = { findOneById: sinon.stub() };
const getActiveProvider = sinon.stub();
const getProviderCapabilities = sinon.stub();
const getTypeForRoom = sinon.stub();
const sendMessage = sinon.stub();
const broadcast = sinon.stub();
const loggerError = sinon.stub();

const groupCall = {
	_id: 'call1',
	type: 'videoconference',
	rid: 'room1',
	status: VideoConferenceStatus.STARTED,
	title: 'Weekly sync',
	anonymousUsers: 0,
	providerName: 'livekit',
	createdAt: new Date('2026-01-01T00:00:00.000Z'),
	_updatedAt: new Date('2026-01-01T00:00:00.000Z'),
	createdBy: conferenceLinkCreator,
	messages: {},
	users: [],
};

describe('VideoConfService.startRoom', () => {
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
					error = loggerError;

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
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage } });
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
					getActiveProvider,
					isProviderAvailable: () => false,
					getProviderCapabilities,
					getProviderAppId: noop,
					getProviderList: () => [],
				},
			},
		});
		mock.module('../../lib/videoConfTypes', { exports: { videoConfTypes: { isCallManagedByApp: () => false, getTypeForRoom } } });
		mock.module('../../meteor-methods/rooms/addUsersToRoom', { exports: { addUsersToRoomMethod: async () => undefined } });
		mock.module('../../settings', { exports: { settings: { get: noop } } });
		({ VideoConfService } = await import('./service'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		for (const stub of [
			...Object.values(VideoConferenceModelMock),
			VideoConferenceRoomsMock.findOneById,
			RoomsMock.findOneById,
			UsersMock.findOneById,
			getActiveProvider,
			getProviderCapabilities,
			getTypeForRoom,
			sendMessage,
			broadcast,
			loggerError,
		]) {
			stub.reset();
		}
		mockModel('VideoConference', VideoConferenceModelMock);
		mockModel('VideoConferenceRooms', VideoConferenceRoomsMock);
		mockModel('Rooms', RoomsMock);
		mockModel('Users', UsersMock);
		mockModel('Messages', { setBlocksById: sinon.stub().resolves() });
		mockModel('Subscriptions', { findByRoomId: sinon.stub().returns({ toArray: sinon.stub().resolves([]) }) });
		service = new VideoConfService();

		getActiveProvider.returns('livekit');
		getProviderCapabilities.returns({ embedded: true });
		broadcast.resolves();
		VideoConferenceRoomsMock.findOneById.resolves(createFakeConferenceLink());
		VideoConferenceModelMock.findOneActiveByConferenceRoomId.resolves(null);
		VideoConferenceModelMock.createGroup.resolves('call1');
		VideoConferenceModelMock.findOneById.callsFake(async () => ({ ...groupCall, messages: {}, users: [] }));
		RoomsMock.findOneById.resolves({ _id: 'room1', t: 'p', name: 'planning' });
		UsersMock.findOneById.resolves({ _id: 'creator', name: 'Creator User', username: 'creator.user' });
		getTypeForRoom.resolves({ type: 'videoconference' });
		sendMessage.resolves({ _id: 'msg1' });
	});

	// A conference started anywhere else keeps out of the unique link index.
	it('start passes no link field', async () => {
		const create = sinon.spy(service, 'create');

		await service.start('creator', 'room1', { title: 'Planning', allowRinging: false });

		for (const data of [create.firstCall.args[0], VideoConferenceModelMock.createGroup.firstCall.args[0]]) {
			expect(Object.keys(data)).to.not.include('conferenceRoomId');
		}
		expect(VideoConferenceRoomsMock.findOneById.called).to.be.false;
	});

	it("starts with the link's title and fields", async () => {
		const result = await service.startRoom('creator', 'link1', { allowRinging: false });

		expect(VideoConferenceRoomsMock.findOneById.firstCall.args[0]).to.equal('link1');
		expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.include({
			rid: 'room1',
			title: 'Weekly sync',
			conferenceRoomId: 'link1',
		});
		expect(sendMessage.calledOnce).to.be.true;
		expect(result).to.deep.equal({ type: 'videoconference', callId: 'call1', rid: 'room1' });
	});

	// Nothing else tells the room before someone joins, so its links would not show the conference runs.
	it('tells the room about the conference it started', async () => {
		await service.startRoom('creator', 'link1', {});

		expect(broadcast.calledWith('room.video-conference', { rid: 'room1', callId: 'call1' })).to.be.true;
	});

	it('refuses an unknown link', async () => {
		VideoConferenceRoomsMock.findOneById.resolves(null);

		await expect(service.startRoom('creator', 'nowhere', {})).to.be.rejectedWith('error-invalid-conference-room');
		expect(VideoConferenceModelMock.createGroup.called).to.be.false;
	});

	it("starts in the link's room", async () => {
		VideoConferenceRoomsMock.findOneById.resolves(createFakeConferenceLink({ rid: 'other-room' }));
		RoomsMock.findOneById.callsFake(async (rid: IRoom['_id']) => ({ _id: rid, t: 'p', name: rid }));

		const result = await service.startRoom('creator', 'link1', {});

		expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.include({ rid: 'other-room' });
		expect(result).to.include({ rid: 'other-room' });
	});

	it('returns the live conference as is', async () => {
		VideoConferenceModelMock.findOneActiveByConferenceRoomId.resolves({ _id: 'live-call', rid: 'room1' });

		const result = await service.startRoom('creator', 'link1', { allowRinging: true });

		expect(result).to.deep.equal({ type: 'videoconference', callId: 'live-call', rid: 'room1' });
		expect(VideoConferenceModelMock.findOneActiveByConferenceRoomId.calledOnceWith('link1')).to.be.true;
		expect(VideoConferenceModelMock.createGroup.called).to.be.false;
		expect(sendMessage.called).to.be.false;
		expect(broadcast.called).to.be.false;
	});

	// Two people confirming the start at once: the unique link index lets one insert through, and the other
	// joins the conference that won instead of failing.
	it('a duplicate key returns the conference that won', async () => {
		VideoConferenceModelMock.createGroup.rejects(createDuplicateKeyError());
		VideoConferenceModelMock.findOneActiveByConferenceRoomId.onSecondCall().resolves({ _id: 'winner', rid: 'room1' });

		const result = await service.startRoom('creator', 'link1', {});

		expect(result).to.deep.equal({ type: 'videoconference', callId: 'winner', rid: 'room1' });
		expect(sendMessage.called).to.be.false;
		expect(loggerError.called).to.be.false;
	});

	it('rethrows when nothing is live', async () => {
		VideoConferenceModelMock.createGroup.rejects(createDuplicateKeyError());

		await expect(service.startRoom('creator', 'link1', {})).to.be.rejectedWith('E11000');
	});

	it('a one-to-one DM start from a link is a group conference', async () => {
		getTypeForRoom.callsFake(async (_room: IRoom, allowRinging: boolean) =>
			allowRinging ? { type: 'direct', status: VideoConferenceStatus.CALLING } : { type: 'videoconference' },
		);
		RoomsMock.findOneById.resolves({ _id: 'room1', t: 'd', uids: ['creator', 'other'] });

		const result = await service.startRoom('creator', 'link1', { allowRinging: true });

		expect(result.type).to.equal('videoconference');
		expect(VideoConferenceModelMock.createDirect.called).to.be.false;
		expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.include({ ringing: true, title: 'Weekly sync' });
	});

	it('a one-to-one DM start from a link without the ring rings nobody', async () => {
		getTypeForRoom.callsFake(async (_room: IRoom, allowRinging: boolean) =>
			allowRinging ? { type: 'direct', status: VideoConferenceStatus.CALLING } : { type: 'videoconference' },
		);
		RoomsMock.findOneById.resolves({ _id: 'room1', t: 'd', uids: ['creator', 'other'] });

		await service.startRoom('creator', 'link1', { allowRinging: false });

		expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.not.have.property('ringing');
	});

	it('a group DM keeps its ring', async () => {
		getTypeForRoom.resolves({ type: 'videoconference', ringing: true });

		await service.startRoom('creator', 'link1', { allowRinging: true });

		expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.include({ ringing: true, conferenceRoomId: 'link1' });
	});

	it('refuses a livechat room', async () => {
		getTypeForRoom.resolves({ type: 'livechat' });

		await expect(service.startRoom('creator', 'link1', {})).to.be.rejectedWith('error-video-conf-links-not-supported');
		expect(VideoConferenceModelMock.createGroup.called).to.be.false;
	});

	it('refuses a provider that is not embedded', async () => {
		getProviderCapabilities.returns(undefined);
		service.getProviderManager = async () => ({ isFullyConfigured: async () => true });

		await expect(service.startRoom('creator', 'link1', {})).to.be.rejectedWith('error-video-conf-links-not-supported');
		expect(VideoConferenceRoomsMock.findOneById.called).to.be.false;
	});

	// A link belongs to the provider it was made for; another provider has no way to run its conferences.
	it('refuses a link made for another provider', async () => {
		VideoConferenceRoomsMock.findOneById.resolves(createFakeConferenceLink({ providerName: 'other-provider' }));

		await expect(service.startRoom('creator', 'link1', {})).to.be.rejectedWith('error-video-conf-links-not-supported');
		expect(VideoConferenceModelMock.createGroup.called).to.be.false;
	});

	describe('canRunLink', () => {
		it('runs a link with the embedded provider it was made for', async () => {
			expect(await service.canRunLink(createFakeConferenceLink())).to.be.true;
		});

		it('does not run a link made for another provider', async () => {
			expect(await service.canRunLink(createFakeConferenceLink({ providerName: 'other-provider' }))).to.be.false;
		});

		it('does not run a link without an active provider', async () => {
			getActiveProvider.returns(undefined);

			expect(await service.canRunLink(createFakeConferenceLink())).to.be.false;
		});

		it('does not run a link with a provider that is not embedded', async () => {
			getProviderCapabilities.returns(undefined);

			expect(await service.canRunLink(createFakeConferenceLink())).to.be.false;
		});
	});
});
