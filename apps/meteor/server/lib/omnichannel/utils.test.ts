import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const mockUsers = {
	findOneById: sinon.stub(),
	setLivechatStatus: sinon.stub(),
	setLivechatStatusIf: sinon.stub(),
};

const mockCallbacks = {
	runAsync: sinon.stub(),
};

const mockNotifyOnUserChange = sinon.stub();

const mockBusinessHourManager = {
	allowAgentChangeServiceStatus: sinon.stub(),
};

const mockRoutingManager = {
	getConfig: sinon.stub(),
};

let setUserStatusLivechat: typeof import('./utils').setUserStatusLivechat;
let setUserStatusLivechatIf: typeof import('./utils').setUserStatusLivechatIf;

describe('omnichannel utils', () => {
	before(async () => {
		mock.module('../callbacks', { exports: { callbacks: mockCallbacks } });
		mock.module('../notifyListener', { exports: { notifyOnUserChange: mockNotifyOnUserChange } });
		mock.module('./business-hour', { exports: { businessHourManager: mockBusinessHourManager } });
		mock.module('./RoutingManager', { exports: { RoutingManager: mockRoutingManager } });
		({ setUserStatusLivechat, setUserStatusLivechatIf } = await import('./utils'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Users', mockUsers);
	});

	beforeEach(() => {
		mockUsers.findOneById.reset();
		mockUsers.setLivechatStatus.reset();
		mockUsers.setLivechatStatusIf.reset();
		mockCallbacks.runAsync.reset();
		mockNotifyOnUserChange.reset();
		mockBusinessHourManager.allowAgentChangeServiceStatus.reset();
		mockRoutingManager.getConfig.reset();
	});

	describe('setUserStatusLivechat', () => {
		it('should trigger callback and notify user change when status changes and modifiedCount > 0', async () => {
			const updateResult = { modifiedCount: 1 };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE });
			mockUsers.setLivechatStatus.resolves(updateResult);

			const result = await setUserStatusLivechat('user-1', ILivechatAgentStatus.AVAILABLE);

			expect(result).to.equal(updateResult);
			expect(mockUsers.findOneById.calledOnceWithExactly('user-1', { projection: { statusLivechat: 1 } })).to.equal(true);
			expect(mockUsers.setLivechatStatus.calledOnceWithExactly('user-1', ILivechatAgentStatus.AVAILABLE)).to.equal(true);
			expect(
				mockCallbacks.runAsync.calledOnceWithExactly('livechat.setUserStatusLivechat', {
					userId: 'user-1',
					status: ILivechatAgentStatus.AVAILABLE,
				}),
			).to.equal(true);
			expect(
				mockNotifyOnUserChange.calledOnceWithExactly({
					id: 'user-1',
					clientAction: 'updated',
					diff: {
						statusLivechat: ILivechatAgentStatus.AVAILABLE,
						livechatStatusSystemModified: false,
					},
				}),
			).to.equal(true);
		});

		it('should not trigger callback or notify user change on repeated status even when modifiedCount > 0', async () => {
			const updateResult = { modifiedCount: 1 };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });
			mockUsers.setLivechatStatus.resolves(updateResult);

			const result = await setUserStatusLivechat('user-1', ILivechatAgentStatus.AVAILABLE);

			expect(result).to.equal(updateResult);
			expect(mockUsers.setLivechatStatus.calledOnceWithExactly('user-1', ILivechatAgentStatus.AVAILABLE)).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});

		it('should not trigger callback or notify user change when modifiedCount is 0', async () => {
			const updateResult = { modifiedCount: 0 };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });
			mockUsers.setLivechatStatus.resolves(updateResult);

			const result = await setUserStatusLivechat('user-1', ILivechatAgentStatus.NOT_AVAILABLE);

			expect(result).to.equal(updateResult);
			expect(mockUsers.setLivechatStatus.calledOnceWithExactly('user-1', ILivechatAgentStatus.NOT_AVAILABLE)).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});
	});

	describe('setUserStatusLivechatIf', () => {
		it('should trigger callback and notify user change when status changes and modifiedCount > 0', async () => {
			const updateResult = { modifiedCount: 1 };
			const condition = { statusLivechat: ILivechatAgentStatus.AVAILABLE };
			const fields = { livechatStatusSystemModified: true };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });
			mockUsers.setLivechatStatusIf.resolves(updateResult);

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.NOT_AVAILABLE, condition, fields);

			expect(result).to.equal(updateResult);
			expect(mockUsers.findOneById.calledOnceWithExactly('user-1', { projection: { statusLivechat: 1 } })).to.equal(true);
			expect(mockUsers.setLivechatStatusIf.calledOnceWithExactly('user-1', ILivechatAgentStatus.NOT_AVAILABLE, condition, fields)).to.equal(
				true,
			);
			expect(
				mockCallbacks.runAsync.calledOnceWithExactly('livechat.setUserStatusLivechat', {
					userId: 'user-1',
					status: ILivechatAgentStatus.NOT_AVAILABLE,
				}),
			).to.equal(true);
			expect(
				mockNotifyOnUserChange.calledOnceWithExactly({
					id: 'user-1',
					clientAction: 'updated',
					diff: {
						livechatStatusSystemModified: true,
						statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE,
					},
				}),
			).to.equal(true);
		});

		it('should preserve DB write but skip callback and notify on repeated not-available status', async () => {
			const updateResult = { modifiedCount: 1 };
			const fields = { livechatStatusSystemModified: true };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE });
			mockUsers.setLivechatStatusIf.resolves(updateResult);

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.NOT_AVAILABLE, {}, fields);

			expect(result).to.equal(updateResult);
			expect(mockUsers.setLivechatStatusIf.calledOnceWithExactly('user-1', ILivechatAgentStatus.NOT_AVAILABLE, {}, fields)).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});

		it('should preserve DB write but skip callback and notify on repeated available status', async () => {
			const updateResult = { modifiedCount: 1 };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });
			mockUsers.setLivechatStatusIf.resolves(updateResult);

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.AVAILABLE);

			expect(result).to.equal(updateResult);
			expect(mockUsers.setLivechatStatusIf.calledOnceWithExactly('user-1', ILivechatAgentStatus.AVAILABLE, undefined, undefined)).to.equal(
				true,
			);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});

		it('should not trigger callback or notify user change when modifiedCount is 0', async () => {
			const updateResult = { modifiedCount: 0 };
			mockUsers.findOneById.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });
			mockUsers.setLivechatStatusIf.resolves(updateResult);

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.NOT_AVAILABLE);

			expect(result).to.equal(updateResult);
			expect(
				mockUsers.setLivechatStatusIf.calledOnceWithExactly('user-1', ILivechatAgentStatus.NOT_AVAILABLE, undefined, undefined),
			).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});
	});
});
