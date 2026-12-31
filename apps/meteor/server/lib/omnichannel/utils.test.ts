import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ILivechatAgentStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const mockUsers = {
	findOneAndUpdate: sinon.stub(),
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

const matchedResult = {
	acknowledged: true,
	matchedCount: 1,
	modifiedCount: 1,
	upsertedCount: 0,
	upsertedId: null,
};

const unmatchedResult = {
	acknowledged: true,
	matchedCount: 0,
	modifiedCount: 0,
	upsertedCount: 0,
	upsertedId: null,
};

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
		mockUsers.findOneAndUpdate.reset();
		mockCallbacks.runAsync.reset();
		mockNotifyOnUserChange.reset();
		mockBusinessHourManager.allowAgentChangeServiceStatus.reset();
		mockRoutingManager.getConfig.reset();
	});

	describe('setUserStatusLivechat', () => {
		it('should trigger callback and notify user change when status changes atomically', async () => {
			mockUsers.findOneAndUpdate.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE });

			const result = await setUserStatusLivechat('user-1', ILivechatAgentStatus.AVAILABLE);

			expect(result).to.deep.equal(matchedResult);
			expect(
				mockUsers.findOneAndUpdate.calledOnceWithExactly(
					{ _id: 'user-1' },
					{ $set: { statusLivechat: ILivechatAgentStatus.AVAILABLE, livechatStatusSystemModified: false } },
					{ returnDocument: 'before', projection: { statusLivechat: 1 } },
				),
			).to.equal(true);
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

		it('should preserve DB write and skip callback and notify on repeated status', async () => {
			mockUsers.findOneAndUpdate.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });

			const result = await setUserStatusLivechat('user-1', ILivechatAgentStatus.AVAILABLE);

			expect(result).to.deep.equal(matchedResult);
			expect(
				mockUsers.findOneAndUpdate.calledOnceWithExactly(
					{ _id: 'user-1' },
					{ $set: { statusLivechat: ILivechatAgentStatus.AVAILABLE, livechatStatusSystemModified: false } },
					{ returnDocument: 'before', projection: { statusLivechat: 1 } },
				),
			).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});

		it('should not trigger callback or notify user change when no user matches', async () => {
			mockUsers.findOneAndUpdate.resolves(null);

			const result = await setUserStatusLivechat('user-1', ILivechatAgentStatus.NOT_AVAILABLE);

			expect(result).to.deep.equal(unmatchedResult);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});
	});

	describe('setUserStatusLivechatIf', () => {
		it('should trigger callback and notify user change when status changes atomically', async () => {
			const condition = { statusLivechat: ILivechatAgentStatus.AVAILABLE };
			const fields = { livechatStatusSystemModified: true };
			mockUsers.findOneAndUpdate.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.NOT_AVAILABLE, condition, fields);

			expect(result).to.deep.equal(matchedResult);
			expect(
				mockUsers.findOneAndUpdate.calledOnceWithExactly(
					{ _id: 'user-1', ...condition },
					{ $set: { statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE, ...fields } },
					{ returnDocument: 'before', projection: { statusLivechat: 1 } },
				),
			).to.equal(true);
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

		it('should preserve extra-field write and skip callback and notify on repeated not-available status', async () => {
			const fields = { livechatStatusSystemModified: true };
			mockUsers.findOneAndUpdate.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE });

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.NOT_AVAILABLE, {}, fields);

			expect(result).to.deep.equal(matchedResult);
			expect(
				mockUsers.findOneAndUpdate.calledOnceWithExactly(
					{ _id: 'user-1' },
					{ $set: { statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE, ...fields } },
					{ returnDocument: 'before', projection: { statusLivechat: 1 } },
				),
			).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});

		it('should preserve DB write and skip callback and notify on repeated available status', async () => {
			mockUsers.findOneAndUpdate.resolves({ _id: 'user-1', statusLivechat: ILivechatAgentStatus.AVAILABLE });

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.AVAILABLE);

			expect(result).to.deep.equal(matchedResult);
			expect(
				mockUsers.findOneAndUpdate.calledOnceWithExactly(
					{ _id: 'user-1' },
					{ $set: { statusLivechat: ILivechatAgentStatus.AVAILABLE } },
					{ returnDocument: 'before', projection: { statusLivechat: 1 } },
				),
			).to.equal(true);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});

		it('should not trigger callback or notify user change when condition does not match', async () => {
			mockUsers.findOneAndUpdate.resolves(null);

			const result = await setUserStatusLivechatIf('user-1', ILivechatAgentStatus.NOT_AVAILABLE);

			expect(result).to.deep.equal(unmatchedResult);
			expect(mockCallbacks.runAsync.called).to.equal(false);
			expect(mockNotifyOnUserChange.called).to.equal(false);
		});
	});
});
