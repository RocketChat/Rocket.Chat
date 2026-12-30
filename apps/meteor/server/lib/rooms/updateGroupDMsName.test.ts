import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const countGroupDMsByUids = sinon.stub();
const findGroupDMsByUids = sinon.stub();
const findUsersByIds = sinon.stub();
const findSubsByRoomId = sinon.stub();
const updateNameAndFnameById = sinon.stub();
const notifyOnSubscriptionChangedByRoomId = sinon.stub();

let updateGroupDMsName: typeof import('./updateGroupDMsName').updateGroupDMsName;

const cursorOf = (docs: unknown[]) => ({
	toArray: async () => docs,
	forEach: async (fn: (doc: any) => Promise<void> | void) => {
		for (const doc of docs) {
			await fn(doc);
		}
	},
	[Symbol.asyncIterator]: async function* () {
		for (const doc of docs) {
			yield doc;
		}
	},
});

describe('updateGroupDMsName', () => {
	before(async () => {
		mockModel('Rooms', { countGroupDMsByUids, findGroupDMsByUids });
		mockModel('Users', { findByIds: findUsersByIds });
		mockModel('Subscriptions', { findByRoomId: findSubsByRoomId, updateNameAndFnameById });
		mock.module('../notifyListener', {
			exports: { notifyOnSubscriptionChangedByRoomId },
		});

		({ updateGroupDMsName } = await import('./updateGroupDMsName'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		countGroupDMsByUids.reset();
		findGroupDMsByUids.reset();
		findUsersByIds.reset();
		findSubsByRoomId.reset();
		updateNameAndFnameById.reset();
		notifyOnSubscriptionChangedByRoomId.reset();
	});

	it('should return early if the user has no username', async () => {
		await updateGroupDMsName({ _id: 'u1', username: undefined, name: 'User 1' });
		expect(countGroupDMsByUids.called).to.equal(false);
	});

	it('should return early if the user is in no group DMs', async () => {
		countGroupDMsByUids.resolves(0);

		await updateGroupDMsName({ _id: 'u1', username: 'user1', name: 'User 1' });

		expect(countGroupDMsByUids.calledOnceWith(['u1'])).to.equal(true);
		expect(findGroupDMsByUids.called).to.equal(false);
	});

	it('should update subscriptions for group DMs with 3 or more members', async () => {
		countGroupDMsByUids.resolves(1);
		findGroupDMsByUids
			.onFirstCall()
			.returns(cursorOf([{ _id: 'room1', uids: ['u1', 'u2', 'u3'] }]))
			.onSecondCall()
			.returns(cursorOf([{ _id: 'room1', uids: ['u1', 'u2', 'u3'] }]));

		findUsersByIds.returns(
			cursorOf([
				{ _id: 'u2', username: 'user2', name: 'User Two' },
				{ _id: 'u3', username: 'user3', name: 'User Three' },
			]),
		);

		findSubsByRoomId.returns(
			cursorOf([
				{ _id: 'sub1', u: { _id: 'u1' } },
				{ _id: 'sub2', u: { _id: 'u2' } },
				{ _id: 'sub3', u: { _id: 'u3' } },
			]),
		);

		updateNameAndFnameById.resolves({ modifiedCount: 1 });

		await updateGroupDMsName({ _id: 'u1', username: 'user1', name: 'User One Updated' });

		expect(updateNameAndFnameById.callCount).to.equal(3);
		expect(updateNameAndFnameById.firstCall.args).to.deep.equal([
			'sub1',
			'user3,user2',
			'User Three, User Two',
			{ session: undefined },
		]);
		expect(notifyOnSubscriptionChangedByRoomId.calledWith('room1')).to.equal(true);
	});

	it('should skip rooms with fewer than 3 members to prevent duplicate key collisions', async () => {
		countGroupDMsByUids.resolves(1);
		findGroupDMsByUids
			.onFirstCall()
			.returns(cursorOf([{ _id: 'shrunkRoom', uids: ['u1', 'u2'] }]))
			.onSecondCall()
			.returns(cursorOf([{ _id: 'shrunkRoom', uids: ['u1', 'u2'] }]));

		findUsersByIds.returns(cursorOf([{ _id: 'u2', username: 'user2', name: 'User Two' }]));

		await updateGroupDMsName({ _id: 'u1', username: 'user1', name: 'User One Updated' });

		expect(findSubsByRoomId.called).to.equal(false);
		expect(updateNameAndFnameById.called).to.equal(false);
	});

	it('should skip rooms with fewer than 3 resolved users while still updating valid rooms', async () => {
		countGroupDMsByUids.resolves(2);
		findGroupDMsByUids
			.onFirstCall()
			.returns(
				cursorOf([
					{ _id: 'missingUserRoom', uids: ['u1', 'u2', 'missing'] },
					{ _id: 'validRoom', uids: ['u1', 'u2', 'u3'] },
				]),
			)
			.onSecondCall()
			.returns(
				cursorOf([
					{ _id: 'missingUserRoom', uids: ['u1', 'u2', 'missing'] },
					{ _id: 'validRoom', uids: ['u1', 'u2', 'u3'] },
				]),
			);

		findUsersByIds.returns(
			cursorOf([
				{ _id: 'u2', username: 'user2', name: 'User Two' },
				{ _id: 'u3', username: 'user3', name: 'User Three' },
			]),
		);

		findSubsByRoomId.returns(cursorOf([{ _id: 'sub1', u: { _id: 'u1' } }]));
		updateNameAndFnameById.resolves({ modifiedCount: 1 });

		await updateGroupDMsName({ _id: 'u1', username: 'user1', name: 'User One Updated' });

		expect(findSubsByRoomId.calledOnceWith('validRoom')).to.equal(true);
		expect(updateNameAndFnameById.callCount).to.equal(1);
	});

	it('should skip rooms without uids without breaking loop execution for other rooms', async () => {
		countGroupDMsByUids.resolves(1);
		findGroupDMsByUids
			.onFirstCall()
			.returns(cursorOf([{ _id: 'roomWithNoUids' }, { _id: 'validRoom', uids: ['u1', 'u2', 'u3'] }]))
			.onSecondCall()
			.returns(cursorOf([{ _id: 'roomWithNoUids' }, { _id: 'validRoom', uids: ['u1', 'u2', 'u3'] }]));

		findUsersByIds.returns(
			cursorOf([
				{ _id: 'u2', username: 'user2', name: 'User Two' },
				{ _id: 'u3', username: 'user3', name: 'User Three' },
			]),
		);

		findSubsByRoomId.returns(cursorOf([{ _id: 'sub1', u: { _id: 'u1' } }]));

		updateNameAndFnameById.resolves({ modifiedCount: 1 });

		await updateGroupDMsName({ _id: 'u1', username: 'user1', name: 'User One Updated' });

		expect(findSubsByRoomId.calledOnceWith('validRoom')).to.equal(true);
	});
});
