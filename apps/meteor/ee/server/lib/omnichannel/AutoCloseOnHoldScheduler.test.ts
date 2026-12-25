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
const mockLivechatCloseRoom = sinon.stub();
const settingsGet = sinon.stub().returns(300);
const mockLivechatRooms = {
	findOneById: sinon.stub(),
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

const infoStub = sinon.stub();
const debugStub = sinon.stub();
const mockLogger = {
	section: sinon.stub().returns({
		info: infoStub,
		debug: debugStub,
	}),
};

let AutoCloseOnHoldSchedulerClass: any;

describe('AutoCloseOnHoldScheduler', () => {
	before(async () => {
		mock.module('@rocket.chat/agenda', { exports: { Agenda: MockAgendaClass } });
		mockDatabase({ db: {} });
		mock.module('../../../../server/lib/omnichannel/closeRoom', { exports: { closeRoom: mockLivechatCloseRoom } });
		mock.module('../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		mock.module('./logger', { exports: { schedulerLogger: mockLogger } });
		({ AutoCloseOnHoldSchedulerClass } = await import('./AutoCloseOnHoldScheduler'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatRooms', mockLivechatRooms);
		mockModel('Users', mockUsers);
	});

	it('should call logger.section upon instantiating', () => {
		expect(mockLogger.section.called).to.be.true;
	});

	describe('init', () => {
		beforeEach(() => {
			mockAgendaStart.resetHistory();
			mockAgendaScheduler.resetHistory();
		});

		it('should do nothing if scheduler is already running', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();
			scheduler.running = true;

			await scheduler.init();

			expect(mockAgendaScheduler.called).to.be.false;
		});

		it('should succesfully init the scheduler', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			await scheduler.init();

			expect(mockAgendaStart.calledOnce).to.be.true;
			expect(scheduler.running).to.be.true;
			expect(infoStub.calledWith('Service started')).to.be.true;
		});

		it('should define the handler of new and pending jobs before starting', async () => {
			mockAgendaDefine.resetHistory();
			mockAgendaJobs.returns([{ attrs: { name: 'omnichannel_auto_close_on_hold_scheduler-roomId' } }]);
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			await scheduler.init();

			expect(mockAgendaDefine.args.map(([name]) => name)).to.deep.equal([
				'omnichannel_auto_close_on_hold_scheduler',
				'omnichannel_auto_close_on_hold_scheduler-roomId',
			]);
			expect(mockAgendaDefine.calledBefore(mockAgendaStart)).to.be.true;
			mockAgendaJobs.returns([]);
		});
	});

	describe('scheduleRoom', () => {
		beforeEach(() => {
			mockAgendaCancel.resetHistory();
		});

		it('should fail if scheduler has not been init', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			try {
				await scheduler.scheduleRoom('roomId', 5, 'test comment');
			} catch (e: any) {
				expect(e.message).to.equal('AutoCloseOnHoldScheduler is not running');
			}
		});

		it('should schedule a room', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			await scheduler.init();
			await scheduler.scheduleRoom('roomId', 5, 'test comment');

			const myScheduleTime = moment(new Date()).add(5, 's').toDate();
			expect(mockAgendaCancel.calledWith({ 'data.roomId': 'roomId' })).to.be.true;
			const funcScheduleTime = mockAgendaScheduler.getCall(0).firstArg;

			expect(funcScheduleTime).to.be.closeToTime(myScheduleTime, 5);
			expect(mockAgendaScheduler.getCall(0).args[1]).to.equal('omnichannel_auto_close_on_hold_scheduler');
		});
	});

	describe('unscheduleRoom', () => {
		beforeEach(() => {
			mockAgendaCancel.resetHistory();
		});

		it('should fail if scheduler has not been init', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			try {
				await scheduler.unscheduleRoom('roomId');
			} catch (e: any) {
				expect(e.message).to.equal('AutoCloseOnHoldScheduler is not running');
			}
		});

		it('should call .cancel to unschedule a room', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			await scheduler.init();

			await scheduler.unscheduleRoom('roomId');

			expect(mockAgendaCancel.calledWith({ 'data.roomId': 'roomId' })).to.be.true;
		});
	});

	describe('executeJob', () => {
		beforeEach(() => {
			mockLivechatCloseRoom.resetHistory();
			mockLivechatRooms.findOneById.reset();
			mockUsers.findOneById.reset();
		});

		it('should throw if roomId is invalid', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			mockLivechatRooms.findOneById.returns(null);
			mockUsers.findOneById.returns({ _id: 'rocket.cat' });

			try {
				await scheduler.executeJob({ attrs: { data: { roomId: 'roomId', comment: 'comment' } } });
			} catch (e: any) {
				expect(e.message).to.be.equal(
					'Unable to process AutoCloseOnHoldScheduler job because room or user not found for roomId: roomId and userId: rocket.cat',
				);
			}
		});

		it('should throw if user returned from scheduleUser is invalid', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			mockLivechatRooms.findOneById.returns({ _id: 'me' });
			mockUsers.findOneById.returns(null);

			try {
				await scheduler.executeJob({ attrs: { data: { roomId: 'roomId', comment: 'comment' } } });
			} catch (e: any) {
				expect(e.message).to.be.equal('Scheduler user not found');
			}
		});

		it('should call Livechat.closeRoom if all data is valid', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			mockLivechatRooms.findOneById.returns({ _id: 'me' });
			mockUsers.findOneById.returns({ _id: 'rocket.cat' });

			await scheduler.executeJob({ attrs: { data: { roomId: 'roomId', comment: 'comment' } } });

			expect(mockLivechatCloseRoom.calledWithMatch({ room: { _id: 'me' }, user: { _id: 'rocket.cat' }, comment: 'comment' }));
		});
	});

	describe('executeJob with auto-close disabled', () => {
		it('should not close the room', async () => {
			mockLivechatCloseRoom.resetHistory();
			settingsGet.returns(0);
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			await scheduler.executeJob({ attrs: { data: { roomId: 'roomId', comment: 'comment' } } });

			expect(mockLivechatCloseRoom.called).to.be.false;
			settingsGet.returns(300);
		});
	});

	describe('getSchedulerUser', () => {
		beforeEach(() => {
			mockUsers.findOneById.reset();
		});

		it('should do nothing when schedulerUser is already set', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();
			scheduler.schedulerUser = { _id: 'me' };

			const user = await scheduler.getSchedulerUser();

			expect(user).to.be.equal(scheduler.schedulerUser);
		});

		it('should fail when rocket.cat does not exist', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			mockUsers.findOneById.returns(null);

			try {
				await scheduler.getSchedulerUser();
			} catch (e: any) {
				expect(e.message).to.be.equal('Scheduler user not found');
			}
		});

		it('should return rocket.cat', async () => {
			const scheduler = new AutoCloseOnHoldSchedulerClass();

			mockUsers.findOneById.returns({ _id: 'rocket.cat' });

			const u = await scheduler.getSchedulerUser();

			expect(u).to.be.an('object').with.property('_id', 'rocket.cat');
		});
	});
});
