import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import Sinon from 'sinon';

import { createFakeMessage, createFakeUser } from '../../../tests/mocks/data';

const models = {
	LivechatContacts: { isContactActiveOnPeriod: Sinon.stub(), markContactActiveForPeriod: Sinon.stub() },
	LivechatInquiry: { markInquiryActiveForPeriod: Sinon.stub() },
	LivechatRooms: {
		getVisitorActiveForPeriodUpdateQuery: Sinon.stub(),
		getAgentLastMessageTsUpdateQuery: Sinon.stub(),
		getResponseByRoomIdUpdateQuery: Sinon.stub(),
	},
};

const settingsGetMock = {
	get: Sinon.stub(),
};

const isMessageFromBotMock = { isMessageFromBot: Sinon.stub() };

let markRoomResponded: any;

describe('markRoomResponded', () => {
	before(async () => {
		mock.module('../../lib/callbacks', { exports: { callbacks: { add: Sinon.stub(), priority: { HIGH: 'high' } } } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnLivechatInquiryChanged: Sinon.stub() } });
		mock.module('../../settings', { exports: { settings: settingsGetMock } });
		mock.module('../../lib/omnichannel/isMessageFromBot', { exports: { default: isMessageFromBotMock } });
		({ markRoomResponded } = await import('./markRoomResponded'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatContacts', models.LivechatContacts);
		mockModel('LivechatInquiry', models.LivechatInquiry);
		mockModel('LivechatRooms', models.LivechatRooms);
	});

	beforeEach(() => {
		models.LivechatContacts.isContactActiveOnPeriod.reset();
		models.LivechatContacts.markContactActiveForPeriod.reset();
		models.LivechatInquiry.markInquiryActiveForPeriod.reset();
		models.LivechatRooms.getVisitorActiveForPeriodUpdateQuery.reset();
		models.LivechatRooms.getAgentLastMessageTsUpdateQuery.reset();
		models.LivechatRooms.getResponseByRoomIdUpdateQuery.reset();

		settingsGetMock.get.reset();
	});

	it('should return void if message is system message', async () => {
		const message = {
			t: 'livechat-started',
		};

		const room = {};

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.undefined;
	});

	it('should return void if message is edited message', async () => {
		const message = {
			editedAt: new Date(),
			editedBy: { _id: '123' },
		};

		const room = {};

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.undefined;
	});

	it('should return void if message is from visitor', async () => {
		const message = {
			token: 'token',
		};

		const room = {};

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.undefined;
	});

	it('should return void if message is from bot and setting is enabled', async () => {
		settingsGetMock.get.withArgs('Omnichannel_Metrics_Ignore_Automatic_Messages').resolves(true);

		const user = createFakeUser({ roles: ['bot'] });

		isMessageFromBotMock.isMessageFromBot.resolves(user);

		const message = createFakeMessage();
		const room = {};

		const res = await markRoomResponded(message, room, user);

		expect(res).to.be.undefined;
	});

	it('should try to mark visitor as active for current period', async () => {
		const message = {};
		const room = { v: { _id: '1234' } };

		await markRoomResponded(message, room, {});

		expect(models.LivechatContacts.markContactActiveForPeriod.calledOnce).to.be.true;
	});

	it('should use the UTC month when the server time zone is already in the next month', async () => {
		const originalTimezone = process.env.TZ;
		process.env.TZ = 'Pacific/Kiritimati';
		const clock = Sinon.useFakeTimers({ now: new Date('2026-01-31T12:00:00.000Z'), toFake: ['Date'] });

		try {
			await markRoomResponded({}, { v: { _id: '1234' } }, {});

			expect(new Date().getMonth()).to.equal(1);
			expect(models.LivechatContacts.markContactActiveForPeriod.firstCall.args[1]).to.equal('2026-01');
		} finally {
			clock.restore();
			if (originalTimezone === undefined) {
				delete process.env.TZ;
			} else {
				process.env.TZ = originalTimezone;
			}
		}
	});

	it('should try to mark inquiry as active for current period when room.v.activity doesnt include current period', async () => {
		const message = {};
		const room = { v: { activity: [] } };

		models.LivechatInquiry.markInquiryActiveForPeriod.resolves({});

		await markRoomResponded(message, room, {});

		expect(models.LivechatInquiry.markInquiryActiveForPeriod.calledOnce).to.be.true;
	});

	it('should pass the current activity to getVisitorActiveForPeriodUpdateQuery so a null value can be healed', async () => {
		const message = {};
		const room = { v: { _id: '1234', activity: null } };
		const roomUpdater = {};

		models.LivechatInquiry.markInquiryActiveForPeriod.resolves({});

		await markRoomResponded(message, room, roomUpdater);

		expect(models.LivechatRooms.getVisitorActiveForPeriodUpdateQuery.calledOnce).to.be.true;
		expect(models.LivechatRooms.getVisitorActiveForPeriodUpdateQuery.getCall(0).args).to.be.deep.equal([
			new Date().toISOString().slice(0, 7),
			roomUpdater,
			null,
		]);
	});

	it('should not coerce an absent activity to null so it still gets the $addToSet treatment', async () => {
		const message = {};
		const room = { v: { _id: '1234' } };
		const roomUpdater = {};

		models.LivechatInquiry.markInquiryActiveForPeriod.resolves({});

		await markRoomResponded(message, room, roomUpdater);

		expect(models.LivechatRooms.getVisitorActiveForPeriodUpdateQuery.calledOnce).to.be.true;
		expect(models.LivechatRooms.getVisitorActiveForPeriodUpdateQuery.getCall(0).args[2]).to.be.undefined;
	});

	it('should return room.responseBy when room is not waiting for response', async () => {
		const message = {};
		const room = { v: { _id: '1234' }, waitingResponse: false, responseBy: { _id: '1234' } };

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.equal(room.responseBy);
		expect(models.LivechatRooms.getAgentLastMessageTsUpdateQuery.calledOnce).to.be.true;
	});

	it('should try to update the lastMessageTs property when a room was already answered by an agent', async () => {
		const message = { u: { _id: '1234', username: 'username' }, ts: new Date() };
		const room = { responseBy: { _id: '1234' }, v: { _id: '1234' } };

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.deep.equal(room.responseBy);
		expect(models.LivechatRooms.getAgentLastMessageTsUpdateQuery.calledOnce).to.be.true;
	});

	it('should add a new responseBy object when room is waiting for response', async () => {
		const message = { u: { _id: '1234', username: 'username' }, ts: new Date() };
		const room = { waitingResponse: true, v: { _id: '1234' } };

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.deep.equal({ _id: '1234', username: 'username', firstResponseTs: message.ts, lastMessageTs: message.ts });
		expect(models.LivechatRooms.getResponseByRoomIdUpdateQuery.calledOnce).to.be.true;
		expect(models.LivechatRooms.getResponseByRoomIdUpdateQuery.getCall(0).args[0]).to.be.deep.equal({
			_id: '1234',
			lastMessageTs: message.ts,
			firstResponseTs: message.ts,
			username: 'username',
		});
	});

	// This should never happpen on the wild, checking because of a data inconsistency bug found
	it('should update only the lastMessageTs property when a room has both waitingResponse and responseBy properties', async () => {
		const message = { u: { _id: '1234', username: 'username' }, ts: new Date() };
		const room = {
			waitingResponse: true,
			responseBy: { _id: '1234', username: 'username', firstResponseTs: new Date() },
			v: { _id: '1234' },
		};

		const res = await markRoomResponded(message, room, {});

		expect(res).to.be.deep.equal({
			_id: '1234',
			username: 'username',
			firstResponseTs: room.responseBy.firstResponseTs,
			lastMessageTs: message.ts,
		});
	});
});
