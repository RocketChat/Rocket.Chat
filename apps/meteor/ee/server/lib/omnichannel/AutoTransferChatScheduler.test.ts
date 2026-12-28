import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockDatabase, mockModel } from '@rocket.chat/models/testing';
import chai, { expect } from 'chai';
import chaiDateTime from 'chai-datetime';
import moment from 'moment';
import sinon from 'sinon';

chai.use(chaiDateTime);

const mockAgendaConstructor = sinon.stub();
const mockAgendaStart = sinon.stub();
const mockAgendaScheduler = sinon.stub();
const mockAgendaCancel = sinon.stub();
const mockAgendaDefine = sinon.stub();
const mockAgendaJobs = sinon.stub().returns([]);
const returnRoomAsInquiryMock = sinon.stub();
const mockLivechatRooms = {
	findOneById: sinon.stub(),
	setAutoTransferOngoingById: sinon.stub(),
	unsetAutoTransferOngoingById: sinon.stub(),
	setAutoTransferredAtById: sinon.stub(),
};
const mockUsers = {
	findOneById: sinon.stub(),
};

class MockAgendaClass {
	constructor(opts: Record<string, any>) {
		mockAgendaConstructor(opts);
	}

	async start() {
		return mockAgendaStart();
	}

	async schedule(...args: any) {
		return mockAgendaScheduler(...args);
	}

	async cancel(...args: any) {
		return mockAgendaCancel(...args);
	}

	async define(...args: any) {
		return mockAgendaDefine(...args);
	}

	async jobs(...args: any) {
		return mockAgendaJobs(...args);
	}
}

const mockLogger = {
	section: sinon.stub().returns({
		info: sinon.stub(),
		debug: sinon.stub(),
		error: sinon.stub(),
	}),
};
const forwardRoomToAgent = sinon.stub();
const settingsGet = sinon.stub();
const routingConfigMock = sinon.stub();
const getNextAgent = sinon.stub();

let AutoTransferChatSchedulerClass: any;

describe('AutoTransferChats', () => {
	before(async () => {
		mock.module('@rocket.chat/agenda', { exports: { Agenda: MockAgendaClass } });
		mockDatabase({ db: {} });
		mock.module('../../../../server/lib/omnichannel/RoutingManager', {
			exports: { RoutingManager: { getConfig: routingConfigMock, getNextAgent } },
		});
		mock.module('../../../../server/lib/omnichannel/Helper', { exports: { forwardRoomToAgent } });
		mock.module('../../../../server/lib/omnichannel/rooms', { exports: { returnRoomAsInquiry: returnRoomAsInquiryMock } });
		mock.module('../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		mock.module('./logger', { exports: { schedulerLogger: mockLogger } });
		({ AutoTransferChatSchedulerClass } = await import('./AutoTransferChatScheduler'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatRooms', mockLivechatRooms);
		mockModel('Users', mockUsers);
	});

	describe('getSchedulerUser', () => {
		it('should return rocket.cat user', async () => {
			const scheduler = new AutoTransferChatSchedulerClass();
			mockUsers.findOneById.resolves({ _id: 'rocket.cat' });
			const user = await scheduler.getSchedulerUser();
			expect(user).to.be.deep.equal({ _id: 'rocket.cat', userType: 'user' });
			expect(mockUsers.findOneById.calledWith('rocket.cat')).to.be.true;
		});
	});

	describe('scheduleRoom', () => {
		it('should schedule a room', async () => {
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();
			scheduler.unscheduleRoom = sinon.stub();

			const myScheduleTime = moment(new Date()).add(10, 's').toDate();
			await scheduler.scheduleRoom('roomId', 10);

			expect(scheduler.unscheduleRoom.calledWith('roomId')).to.be.true;
			expect(mockAgendaScheduler.getCall(0).args[1]).to.be.equal('omnichannel_scheduler');
			const funcScheduleTime = mockAgendaScheduler.getCall(0).firstArg;

			expect(funcScheduleTime).to.be.closeToTime(myScheduleTime, 5);
			expect(mockLivechatRooms.setAutoTransferOngoingById.getCall(0).firstArg).to.be.equal('roomId');
		});
	});

	describe('unscheduleRoom', () => {
		it('should unschedule a room', async () => {
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			await scheduler.unscheduleRoom('roomId');

			expect(mockLivechatRooms.unsetAutoTransferOngoingById.getCall(0).firstArg).to.be.equal('roomId');
			expect(mockAgendaCancel.getCall(0).firstArg).to.be.deep.equal({ 'data.roomId': 'roomId' });
		});
	});

	describe('executeJob', () => {
		it('should execute job', async () => {
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			scheduler.transferRoom = sinon.stub();
			settingsGet.returns(5);

			await scheduler.executeJob({ attrs: { data: { roomId: 'roomId' } } });

			expect(scheduler.transferRoom.getCall(0).firstArg).to.be.equal('roomId');
			expect(mockLivechatRooms.setAutoTransferredAtById.getCall(0).firstArg).to.be.equal('roomId');
		});
		it('should drop the job when auto-transfer is disabled', async () => {
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();
			scheduler.transferRoom = sinon.stub();
			scheduler.unscheduleRoom = sinon.stub();
			settingsGet.returns(0);

			await scheduler.executeJob({ attrs: { data: { roomId: 'roomId' } } });

			expect(scheduler.transferRoom.called).to.be.false;
			expect(scheduler.unscheduleRoom.calledWith('roomId')).to.be.true;
		});
		it('shouldnt fail even if job fails', async () => {
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			scheduler.transferRoom = sinon.stub().throws('dummy error');
			settingsGet.returns(5);

			const r = await scheduler.executeJob({ attrs: { data: { roomId: 'roomId' } } });

			expect(r).to.be.undefined;
		});
	});

	describe('transferRoom', () => {
		beforeEach(() => {
			mockLivechatRooms.findOneById.reset();
			mockUsers.findOneById.reset();
			returnRoomAsInquiryMock.reset();
			getNextAgent.reset();
		});
		it('should not transfer undefined rooms', async () => {
			mockLivechatRooms.findOneById.resolves(undefined);
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			await expect(scheduler.transferRoom('roomId')).to.be.rejectedWith('Room is not open or is not being served by an agent');
		});
		it('should not transfer closed rooms', async () => {
			mockLivechatRooms.findOneById.resolves({ _id: 1 });
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			await expect(scheduler.transferRoom('roomId')).to.be.rejectedWith('Room is not open or is not being served by an agent');
		});
		it('should not transfer unserved rooms', async () => {
			mockLivechatRooms.findOneById.resolves({ _id: 1, open: true });
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			await expect(scheduler.transferRoom('roomId')).to.be.rejectedWith('Room is not open or is not being served by an agent');
		});
		it('should return a room as inquiry when the routing method is not automatic', async () => {
			mockLivechatRooms.findOneById.resolves({ _id: 1, open: true, servedBy: { _id: 2 }, departmentId: undefined });
			mockUsers.findOneById.resolves({ _id: 'rocket.cat' });
			settingsGet.returns(5);
			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			await scheduler.transferRoom('roomId');

			expect(
				returnRoomAsInquiryMock.calledWith(
					sinon.match({ _id: 1, open: true, servedBy: { _id: 2 } }),
					undefined,
					sinon.match({ scope: 'autoTransferUnansweredChatsToQueue', comment: '5', transferredBy: { _id: 'rocket.cat' } }),
				),
			).to.be.true;
		});
		it('should do nothing if routing manager returns no agents for automatic algo', async () => {
			mockLivechatRooms.findOneById.resolves({ _id: 1, open: true, servedBy: { _id: 2 }, departmentId: undefined });
			mockUsers.findOneById.resolves({ _id: 'rocket.cat' });
			routingConfigMock.returns({ autoAssignAgent: true });
			getNextAgent.resolves(undefined);
			settingsGet.returns(5);

			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			const r = await scheduler.transferRoom('roomId');

			expect(getNextAgent.calledWith(undefined, 2)).to.be.true;
			expect(r).to.be.undefined;
			expect(forwardRoomToAgent.notCalled).to.be.true;
		});
		it('should do nothing if cannot find rocket.cat', async () => {
			mockLivechatRooms.findOneById.resolves({ _id: 1, open: true, servedBy: { _id: 2 }, departmentId: undefined });
			mockUsers.findOneById.resolves(undefined);
			routingConfigMock.returns({ autoAssignAgent: true });
			getNextAgent.resolves({ agentId: 3 });
			settingsGet.returns(5);

			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			await expect(scheduler.transferRoom('roomId')).to.be.rejectedWith('error-no-cat');

			expect(getNextAgent.calledWith(undefined, 2)).to.be.true;
			expect(mockUsers.findOneById.called).to.be.true;
			expect(forwardRoomToAgent.notCalled).to.be.true;
		});
		it('should forward room to selected agent', async () => {
			mockLivechatRooms.findOneById.resolves({ _id: 1, open: true, servedBy: { _id: 2 }, departmentId: undefined });
			mockUsers.findOneById.resolves({ _id: 'rocket.cat' });
			routingConfigMock.returns({ autoAssignAgent: true });
			getNextAgent.resolves({ agentId: 3 });
			settingsGet.returns(5);

			const scheduler = new AutoTransferChatSchedulerClass();
			await scheduler.init();

			const r = await scheduler.transferRoom('roomId');

			expect(getNextAgent.calledWith(undefined, 2)).to.be.true;
			expect(r).to.be.undefined;
			expect(
				forwardRoomToAgent.calledWith(
					sinon.match({ _id: 1, open: true, servedBy: { _id: 2 }, departmentId: undefined }),
					sinon.match({
						userId: 3,
						transferredBy: { _id: 'rocket.cat', userType: 'user' },
						transferredTo: { agentId: 3 },
						scope: 'autoTransferUnansweredChatsToAgent',
						comment: '5',
					}),
				),
			).to.be.true;
		});
	});
});
