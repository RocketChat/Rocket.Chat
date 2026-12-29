import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingGetMock = sinon.stub();
const usersModelMock = {
	getAgentInfo: sinon.stub(),
};

const departmentsMock = { findOneById: sinon.stub() };
const queueMonitorMock = { stop: sinon.stub(), scheduleInquiry: sinon.stub() };
const inquiriesMock = { findOneByRoomId: sinon.stub(), getCurrentSortedQueueAsync: sinon.stub(), getQueuedInquiries: sinon.stub() };
const roomsMock = { getMostRecentAverageChatDurationTime: sinon.stub() };

let isAgentWithinChatLimits: any;
let getLivechatQueueInfo: any;
let updateQueueInactivityTimeout: any;

const loadHelper = async () => {
	mock.module('./QueueInactivityMonitor', { exports: { OmnichannelQueueInactivityMonitor: queueMonitorMock } });
	mock.module('../../../../server/lib/omnichannel/settings', { exports: { getInquirySortMechanismSetting: sinon.stub() } });
	mock.module('../../../../lib/livechat/inquiries', { exports: { getOmniChatSortQuery: sinon.stub() } });
	mock.module('../../../../server/settings', { exports: { settings: { get: settingGetMock } } });
	({ isAgentWithinChatLimits, getLivechatQueueInfo, updateQueueInactivityTimeout } = await import('./Helper'));
	mockModel('Users', usersModelMock);
	mockModel('LivechatDepartment', departmentsMock);
	mockModel('LivechatInquiry', inquiriesMock);
	mockModel('Rooms', roomsMock);
};

describe('isAgentWithinChatLimits', () => {
	before(loadHelper);

	after(() => mock.restoreAll());

	beforeEach(() => {
		usersModelMock.getAgentInfo.reset();
		departmentsMock.findOneById.reset();
		settingGetMock.reset();
	});
	it('should return true if no limit is set', async () => {
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 10 });
		expect(res).to.be.true;
	});
	it('should return true when agent is under the agent limit', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 15 } });
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 10 });
		expect(res).to.be.true;
	});
	it('should honor agent limit over global limit', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 15 } });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 10 });
		expect(res).to.be.true;
	});
	it('should use global limit if agent limit is not set', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: undefined } });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 10 });
		expect(res).to.be.false;
	});
	it('should consider a user with the same number of chats as the limit as over the limit', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 15 } });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 15 });
		expect(res).to.be.false;
	});
	it('should honor both department and agent limit when departmentId is passed', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 15 } });
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 10 });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 10, departmentId: 'dept1', departmentChats: 5 });
		expect(res).to.be.true;
	});
	it('should return false for a user under their agent limit but above their department limit', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 15 } });
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 10 });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 11 });
		expect(res).to.be.false;
	});
	it('should return false for a user under their department limit but above their agent limit', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 10 } });
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 15 });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 10 });
		expect(res).to.be.false;
	});
	it('should honor both department and global when agent limit is not set', async () => {
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 15 });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 10 });
		expect(res).to.be.false;
	});
	it('should return false for a user under their global limit but above their department limit', async () => {
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 10 });
		settingGetMock.returns(20);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 11 });
		expect(res).to.be.false;
	});
	it('should return false for a user under their department limit but above the global limit', async () => {
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 10 });
		settingGetMock.returns(5);
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 3 });
		expect(res).to.be.false;
	});
	it('should apply only the department limit if the other 2 limits are not set', async () => {
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 10 });
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 3 });
		expect(res).to.be.true;
	});
	it('should ignore agent limit if its not a valid number (or cast to number)', async () => {
		usersModelMock.getAgentInfo.resolves({ livechat: { maxNumberSimultaneousChat: 'invalid' } });
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11 });
		expect(res).to.be.true;
	});
	it('should ignore the department limit if it is not a valid number (or cast to number)', async () => {
		departmentsMock.findOneById.resolves({ maxNumberSimultaneousChat: 'invalid' });
		const res = await isAgentWithinChatLimits({ agentId: 'kevs', totalChats: 11, departmentId: 'dept1', departmentChats: 11 });
		expect(res).to.be.true;
	});
});

describe('getLivechatQueueInfo', () => {
	before(loadHelper);

	after(() => mock.restoreAll());

	const queuedRoom = { _id: 'rid', departmentId: undefined };

	beforeEach(() => {
		settingGetMock.reset();
		settingGetMock.withArgs('Livechat_waiting_queue').returns(true);
		settingGetMock.withArgs('Omnichannel_calculate_dispatch_service_queue_statistics').returns(true);
		settingGetMock.withArgs('Livechat_number_most_recent_chats_estimate_wait_time').returns(100);
		settingGetMock.withArgs('Livechat_waiting_queue_message').returns('Please wait');
		inquiriesMock.findOneByRoomId.resolves({ _id: 'inquiry', status: 'queued' });
		inquiriesMock.getCurrentSortedQueueAsync.resolves([{ position: 2 }]);
	});

	it('should estimate the wait by dividing the spot by the number of recent chats and scaling the average chat duration', async () => {
		roomsMock.getMostRecentAverageChatDurationTime.resolves({ avgChatDuration: 600 });

		const queueInfo = await getLivechatQueueInfo(queuedRoom);

		expect(queueInfo).to.deep.equal({
			spot: 3,
			estimatedWaitTimeSeconds: 612,
			message: { text: 'Please wait', user: { _id: 'rocket.cat', username: 'rocket.cat' } },
		});
	});

	it('should give the spot without an estimate when no closed chat has a duration', async () => {
		roomsMock.getMostRecentAverageChatDurationTime.resolves(undefined);

		const queueInfo = await getLivechatQueueInfo(queuedRoom);

		expect(queueInfo).to.include({ spot: 3, estimatedWaitTimeSeconds: undefined });
	});

	it('should give no queue info when the waiting queue is off', async () => {
		settingGetMock.withArgs('Livechat_waiting_queue').returns(false);

		expect(await getLivechatQueueInfo(queuedRoom)).to.be.null;
	});

	it('should give no queue info when the inquiry is no longer queued', async () => {
		inquiriesMock.findOneByRoomId.resolves({ _id: 'inquiry', status: 'taken' });

		expect(await getLivechatQueueInfo(queuedRoom)).to.be.null;
	});
});

describe('updateQueueInactivityTimeout', () => {
	before(loadHelper);

	after(() => mock.restoreAll());

	beforeEach(() => {
		settingGetMock.reset();
		queueMonitorMock.stop.reset();
		queueMonitorMock.scheduleInquiry.reset();
		inquiriesMock.getQueuedInquiries.returns([{ _id: 'inquiry', _updatedAt: new Date('2026-01-01T10:00:00Z') }]);
	});

	it('should schedule each queued inquiry to close the maximum wait time after its last update', async () => {
		settingGetMock.withArgs('Livechat_max_queue_wait_time').returns(5);

		await updateQueueInactivityTimeout();

		expect(queueMonitorMock.scheduleInquiry.args).to.deep.equal([['inquiry', new Date('2026-01-01T10:05:00Z')]]);
		expect(queueMonitorMock.stop.called).to.be.false;
	});

	it('should stop the queue timeout and schedule nothing when the maximum wait time is not set', async () => {
		settingGetMock.withArgs('Livechat_max_queue_wait_time').returns(0);

		await updateQueueInactivityTimeout();

		expect(queueMonitorMock.stop.calledOnce).to.be.true;
		expect(queueMonitorMock.scheduleInquiry.called).to.be.false;
	});
});
