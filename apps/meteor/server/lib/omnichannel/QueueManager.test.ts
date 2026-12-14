import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { AppsEngineException } from '@rocket.chat/apps-engine/definition/exceptions';
import { ClientSafeError } from '@rocket.chat/core-services';
import type { ILivechatInquiryRecord, ILivechatVisitor, IOmnichannelRoom } from '@rocket.chat/core-typings';
import { LivechatInquiryStatus, OmnichannelSourceType } from '@rocket.chat/core-typings';
import type { InsertionModel } from '@rocket.chat/model-typings';
import { LivechatInquiryRaw, LivechatRoomsRaw } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import type { Db, Document } from 'mongodb';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import sinon from 'sinon';

const guest = { _id: 'visitor-id', username: 'guest-1', token: 'visitor-token', activity: [] } as unknown as ILivechatVisitor;
const roomInfo = { source: { type: OmnichannelSourceType.WIDGET } };

describe('QueueManager.startConversation', () => {
	let replSet: MongoMemoryReplSet;
	let client: MongoClient;
	let db: Db;
	let startConversation: (room?: Partial<IOmnichannelRoom>) => Promise<{ room: IOmnichannelRoom; inquiry: ILivechatInquiryRecord }>;

	const failCommand = (mode: 'off' | 'alwaysOn' | { times: number }, data: Document) =>
		client.db('admin').command({ configureFailPoint: 'failCommand', mode, data });

	const stored = async () => ({
		rooms: await db.collection('rocketchat_room').find().toArray(),
		inquiries: await db.collection('rocketchat_livechat_inquiry').find().toArray(),
	});

	before(async () => {
		replSet = await MongoMemoryReplSet.create({
			replSet: { count: 1, storageEngine: 'wiredTiger', args: ['--setParameter', 'enableTestCommands=1'] },
		});
		client = await MongoClient.connect(replSet.getUri());
		db = client.db('queue_manager_test');

		const rooms = new LivechatRoomsRaw(db);
		const inquiries = new LivechatInquiryRaw(db);
		await Promise.all([rooms.createIndexes(), inquiries.createIndexes()]);
		mockModel('LivechatRooms', rooms);
		mockModel('LivechatInquiry', inquiries);

		mock.module(require.resolve('meteor/mongo'), {
			exports: {
				MongoInternals: { defaultRemoteCollectionDriver: () => ({ mongo: { db, client } }), NpmModules: { mongodb: { module: {} } } },
			},
		});
		for (const specifier of [
			'./RoutingManager',
			'./departmentsLib',
			'./hooks',
			'./service-status',
			'./settings',
			'./transfer',
			'../../../ee/server/lib/omnichannel/Helper',
			'../../hooks/messages/sendNotificationsOnMessage',
			'../../settings',
		]) {
			mock.module(specifier, { exports: {} });
		}

		const { QueueManager } = await import('./QueueManager');
		QueueManager.patchInquiryStatus(async () => LivechatInquiryStatus.READY);

		startConversation = (room = { fname: 'Guest 1' }) =>
			QueueManager.startConversation(
				'rid',
				{ _id: 'rid', t: 'l', ...room } as InsertionModel<IOmnichannelRoom>,
				guest,
				roomInfo,
				undefined,
				'hello',
			);
	});

	after(async () => {
		mock.restoreAll();
		await client.close();
		await replSet.stop();
	});

	beforeEach(async () => {
		await db.collection('rocketchat_room').deleteMany({});
		await db.collection('rocketchat_livechat_inquiry').deleteMany({});
	});

	afterEach(async () => {
		await failCommand('off', {});
	});

	it('should store the room and its inquiry and return both', async () => {
		const { room, inquiry } = await startConversation();

		expect(room).to.include({ _id: 'rid', fname: 'Guest 1' });
		expect(inquiry).to.include({ rid: 'rid', name: 'Guest 1', message: 'hello', status: LivechatInquiryStatus.READY });
		const { rooms, inquiries } = await stored();
		expect(rooms.map(({ _id }) => _id)).to.deep.equal(['rid']);
		expect(inquiries.map(({ _id }) => _id)).to.deep.equal([inquiry._id]);
	});

	it('should leave no room behind and rethrow when the inquiry cannot be created', async () => {
		await expect(startConversation({})).to.be.rejectedWith('error-invalid-inquiry-name');

		expect(await stored()).to.deep.equal({ rooms: [], inquiries: [] });
	});

	it('should retry up to three transient failures and store the conversation once', async () => {
		await failCommand({ times: 3 }, { failCommands: ['findAndModify'], errorCode: 112, errorLabels: ['TransientTransactionError'] });

		const { inquiry } = await startConversation();

		const { rooms, inquiries } = await stored();
		expect(rooms.map(({ _id }) => _id)).to.deep.equal(['rid']);
		expect(inquiries.map(({ _id }) => _id)).to.deep.equal([inquiry._id]);
	});

	it('should throw error-failed-to-start-conversation and store nothing after a fourth transient failure', async () => {
		await failCommand({ times: 4 }, { failCommands: ['findAndModify'], errorCode: 112, errorLabels: ['TransientTransactionError'] });

		await expect(startConversation()).to.be.rejectedWith('error-failed-to-start-conversation');

		expect(await stored()).to.deep.equal({ rooms: [], inquiries: [] });
	});

	it('should reject with the abort error and not retry when the commit fails', async () => {
		await failCommand('alwaysOn', { failCommands: ['commitTransaction'], errorCode: 50, errorLabels: ['UnknownTransactionCommitResult'] });

		await expect(startConversation()).to.be.rejectedWith('Cannot call abortTransaction after calling commitTransaction');

		expect(await stored()).to.deep.equal({ rooms: [], inquiries: [] });
	});
});

describe('QueueManager', () => {
	const sandbox = sinon.createSandbox();

	const settingsGet = sandbox.stub();
	const triggerEvent = sandbox.stub();
	const prepareLivechatRoom = sandbox.stub();
	const createLivechatRoom = sandbox.stub();
	const noop = async () => undefined;

	const LivechatInquiry = { setStatusById: sandbox.stub() };
	const LivechatRooms = { findOneById: sandbox.stub() };
	const LivechatContacts = { findOneEnabledById: sandbox.stub() };

	const AppEvents = { IPreLivechatRoomCreatePrevent: 'IPreLivechatRoomCreatePrevent' };

	const visitor = { _id: 'visitor', username: 'guest', token: 'token' };
	const source = { type: OmnichannelSourceType.WIDGET };
	const room = { _id: 'rid', contactId: 'contact', v: { _id: visitor._id }, source };
	const verifyingInquiry = { _id: 'inquiry', rid: room._id, status: LivechatInquiryStatus.VERIFYING };

	let QueueManager: any;

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: { self: { triggerEvent } }, AppEvents } });
		mock.module('@rocket.chat/core-services', {
			exports: { ClientSafeError, Message: {}, Omnichannel: { isWithinMACLimit: async () => true } },
		});
		mock.module('./Helper', { exports: { prepareLivechatRoom, createLivechatRoom } });
		mock.module('./RoutingManager', { exports: { RoutingManager: { getConfig: () => ({ autoAssignAgent: true }) } } });
		mock.module('./hooks', {
			exports: { afterInquiryQueued: noop, afterRoomQueued: noop, beforeDelegateAgent: noop, beforeRouteChat: noop, onNewRoom: noop },
		});
		for (const specifier of [
			'../../../ee/server/lib/omnichannel/Helper',
			'../../hooks/messages/sendNotificationsOnMessage',
			'../../database/utils',
		]) {
			mock.module(specifier, { exports: {} });
		}
		mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
		({ QueueManager } = await import('./QueueManager'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.reset();
		mockModel('LivechatInquiry', LivechatInquiry);
		mockModel('LivechatRooms', LivechatRooms);
		mockModel('LivechatContacts', LivechatContacts);

		settingsGet.withArgs('Livechat_accept_chats_with_no_agents').returns(true);
		settingsGet.withArgs('Livechat_Require_Contact_Verification').returns('always');
		settingsGet.withArgs('Livechat_waiting_queue').returns(true);
		LivechatRooms.findOneById.resolves(room);
		LivechatInquiry.setStatusById.callsFake(async (_id: string, status: LivechatInquiryStatus) => ({ ...verifyingInquiry, status }));
	});

	it('should refuse the conversation with error-app-prevented and create no room when an app prevents it', async () => {
		triggerEvent.withArgs(AppEvents.IPreLivechatRoomCreatePrevent).rejects(new AppsEngineException('blocked by app'));

		const error = await QueueManager.requestRoom({ guest: visitor, rid: room._id, roomInfo: { source } }).catch((e: unknown) => e);

		expect(error).to.be.instanceOf(ClientSafeError);
		expect(error).to.include({ error: 'error-app-prevented', reason: 'blocked by app' });
		expect(createLivechatRoom.called).to.be.false;
	});

	it('should move a verifying inquiry to the queue once its contact channel is verified', async () => {
		LivechatContacts.findOneEnabledById.resolves({ channels: [{ verified: true, visitor: { visitorId: visitor._id, source } }] });

		await QueueManager.verifyInquiry(verifyingInquiry, room);

		expect(LivechatInquiry.setStatusById.args).to.deep.equal([[verifyingInquiry._id, LivechatInquiryStatus.QUEUED]]);
	});

	it('should keep the inquiry in verifying while its contact channel is not verified', async () => {
		LivechatContacts.findOneEnabledById.resolves({ channels: [{ verified: false, visitor: { visitorId: visitor._id, source } }] });

		await expect(QueueManager.verifyInquiry(verifyingInquiry, room)).to.be.rejectedWith('error-failed-to-verify-inquiry');

		expect(LivechatInquiry.setStatusById.called).to.be.false;
	});
});
