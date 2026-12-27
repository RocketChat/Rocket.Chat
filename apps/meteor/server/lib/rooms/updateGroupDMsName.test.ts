import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const notifyOnSubscriptionChangedByRoomId = sinon.stub();

const modelsMock = {
	Rooms: {
		findByIds: sinon.stub(),
		findGroupDMsByUids: sinon.stub(),
		countGroupDMsByUids: sinon.stub(),
	},
	Subscriptions: {
		findByRoomId: sinon.stub(),
		updateNameAndFnameById: sinon.stub(),
	},
	Users: {
		findByIds: sinon.stub(),
	},
};

let updateGroupDMsNameByRoomIds: typeof import('./updateGroupDMsName').updateGroupDMsNameByRoomIds;

const asyncCursor = (docs: unknown[]) => ({
	toArray: async () => docs,
	async *[Symbol.asyncIterator]() {
		yield* docs;
	},
});

describe('updateGroupDMsNameByRoomIds', () => {
	before(async () => {
		mock.module('../notifyListener', {
			exports: { notifyOnSubscriptionChangedByRoomId },
		});
		({ updateGroupDMsNameByRoomIds } = await import('./updateGroupDMsName'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('Users', modelsMock.Users);
	});

	beforeEach(() => {
		[
			...Object.values(modelsMock.Rooms),
			...Object.values(modelsMock.Subscriptions),
			modelsMock.Users.findByIds,
			notifyOnSubscriptionChangedByRoomId,
		].forEach((stub) => stub.reset());
	});

	it('returns immediately without querying when roomIds is empty', async () => {
		await updateGroupDMsNameByRoomIds([]);

		expect(modelsMock.Rooms.findByIds.called).to.be.false;
		expect(modelsMock.Users.findByIds.called).to.be.false;
		expect(modelsMock.Subscriptions.findByRoomId.called).to.be.false;
	});

	it('updates subscription name and fname using only the remaining members of a group DM', async () => {
		modelsMock.Rooms.findByIds.returns(asyncCursor([{ _id: 'gdm1', uids: ['u1', 'u2', 'u3'] }]));
		modelsMock.Users.findByIds.returns(
			asyncCursor([
				{ _id: 'u1', username: 'admin', name: 'Admin' },
				{ _id: 'u2', username: 'alice', name: 'Alice' },
				{ _id: 'u3', username: 'bob', name: 'Bob' },
			]),
		);
		modelsMock.Subscriptions.findByRoomId.returns(
			asyncCursor([
				{ _id: 's1', u: { _id: 'u1' } },
				{ _id: 's2', u: { _id: 'u2' } },
				{ _id: 's3', u: { _id: 'u3' } },
			]),
		);
		modelsMock.Subscriptions.updateNameAndFnameById.resolves({ modifiedCount: 1 });

		await updateGroupDMsNameByRoomIds(['gdm1']);

		expect(modelsMock.Subscriptions.updateNameAndFnameById.getCalls().map((call) => call.args)).to.deep.equal([
			['s1', 'alice,bob', 'Alice, Bob', { session: undefined }],
			['s2', 'admin,bob', 'Admin, Bob', { session: undefined }],
			['s3', 'admin,alice', 'Admin, Alice', { session: undefined }],
		]);
		expect(notifyOnSubscriptionChangedByRoomId.callCount).to.equal(3);
	});

	it('skips rooms that resolve to two or fewer remaining members', async () => {
		modelsMock.Rooms.findByIds.returns(asyncCursor([{ _id: 'gdm2', uids: ['u1', 'u2'] }]));
		modelsMock.Users.findByIds.returns(
			asyncCursor([
				{ _id: 'u1', username: 'admin', name: 'Admin' },
				{ _id: 'u2', username: 'alice', name: 'Alice' },
			]),
		);

		await updateGroupDMsNameByRoomIds(['gdm2']);

		expect(modelsMock.Subscriptions.findByRoomId.called).to.be.false;
		expect(modelsMock.Subscriptions.updateNameAndFnameById.called).to.be.false;
		expect(notifyOnSubscriptionChangedByRoomId.called).to.be.false;
	});
});
